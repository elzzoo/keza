import { randomUUID } from "crypto";
import { after } from "next/server";
import { searchEngineStream } from "@/lib/engine/stream";
import { CACHE_VERSION, CACHE_VERSION_FALLBACKS } from "@/lib/engine";
import type { SearchParams, FlightResult } from "@/lib/engine";
import { TRAVELPAYOUTS_SEARCH_BUDGET_MS } from "@/lib/engine/constants";
import { rateLimitResponse } from "@/lib/ratelimit";
import { logError, logWarn } from "@/lib/logger";
import { redis } from "@/lib/redis";
import { trackSearchPerformance, isPerformanceAcceptable } from "@/lib/performance";
import { parseSearchParams } from "@/lib/searchInput";
import { resolveCardMarket } from "@/lib/cardMarket";
import { buildSearchCacheKey } from "@/lib/searchCacheKey";
import { countStreamSearch } from "@/lib/streamSearchCounters";

// Leave time to deliver the final event before the platform stops the function.
export const maxDuration = 10;
const STREAM_BUDGET_MS = 9_000;

/**
 * SSE streaming search endpoint.
 *
 * Sends Server-Sent Events:
 *   data: {"type":"partial","results":[...]}\n\n
 *   data: {"type":"final","results":[...]}\n\n
 *
 * Falls back to {"type":"error","message":"..."} on failure.
 * If only a partial was sent before an error, the client keeps the partial.
 *
 * Performance tracking:
 * - Measures total request time and counts results by their actual source
 * - Logs results to Sentry for performance monitoring
 * - Falls back only to profile-aware caches if search fails
 */
export async function POST(request: Request) {
  const requestId = randomUUID();
  const _t0 = Date.now();

  const limited = await rateLimitResponse(request, {
    namespace: "api:search:stream:post",
    limit: 30,
    windowSeconds: 60,
  });
  if (limited) return limited;

  let body: Partial<SearchParams>;
  try {
    body = await request.json() as Partial<SearchParams>;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const parsed = parseSearchParams(body);
  if (!parsed.ok) {
    return new Response(
      JSON.stringify({ error: parsed.error }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }
  const searchParams = {
      ...parsed.params,
      cardMarket: resolveCardMarket(parsed.params.cardMarket, request.headers.get("x-vercel-ip-country")),
    };
  const { from, to, date, passengers } = searchParams;

  const encoder = new TextEncoder();
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latestPartial: FlightResult[] = [];
  let firstResultTime: number | undefined;

  const stop = () => {
    finished = true;
    clearTimeout(timer);
  };

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: Record<string, unknown> & { results?: FlightResult[] }) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        if (event.results?.length) firstResultTime ??= Date.now() - _t0;
      };

      const finish = (event: Parameters<typeof send>[0]) => {
        if (finished) return;
        stop();
        send(event);
        controller.close();
      };

      // With nothing to show yet, say it failed rather than "no flight".
      timer = setTimeout(() => finish(latestPartial.length
        ? { type: "final", results: latestPartial, partial: true }
        : { type: "error", message: "Search timed out", partialSent: false }
      ), Math.max(0, _t0 + STREAM_BUDGET_MS - Date.now()));

      try {
        const finalResults = await searchEngineStream(
          searchParams,
          (partial: FlightResult[]) => {
            if (finished) return;
            latestPartial = partial;
            send({ type: "partial", results: partial });
          },
          requestId,
          _t0 + TRAVELPAYOUTS_SEARCH_BUDGET_MS,
        );
        if (finished) return;
        finish({ type: "final", results: finalResults });
        const totalTime = Date.now() - _t0;

        after(async () => {
          await Promise.all([
            trackSearchPerformance(`${from}-${to}`, {
              totalTime,
              firstResultTime,
              providerSources: finalResults.map((result) => result.source),
              partial: false,
              fromCache: false,
              totalResultCount: finalResults.length,
            }),
            countStreamSearch(from, to),
          ]);
        });

        if (!isPerformanceAcceptable(totalTime)) {
          logWarn("[api/search/stream] slow search", undefined, {
            route: `${from}-${to}`,
            totalTime,
            firstResultTime,
            totalResults: finalResults.length,
            passengers,
            cabin: searchParams.cabin,
          });
        }
      } catch (err) {
        logError("[api/search/stream]", err, { requestId });

        if (finished) return;
        const partialSent = latestPartial.length > 0;

        // Older unscoped caches cannot safely serve personalized results.
        if (!partialSent) {
          const keyParams = {
            from, to, date,
            tripType: searchParams.tripType!,
            returnDate: searchParams.returnDate,
            stops: searchParams.stops!,
            cabin: searchParams.cabin!,
            passengers,
            userPrograms: searchParams.userPrograms,
            cardMarket: searchParams.cardMarket,
          };
          const versions = [CACHE_VERSION, ...CACHE_VERSION_FALLBACKS];
          let fallbackResults: FlightResult[] = [];
          for (const ver of versions) {
            const cached = await redis
              .get<FlightResult[]>(buildSearchCacheKey(ver, keyParams))
              .catch(() => null);
            if (finished) return;
            if (cached && cached.length > 0) {
              fallbackResults = cached;
              logWarn(
                `[api/search/stream] fallback to cache ${ver}`,
                undefined,
                {
                  route: `${from}-${to}`,
                  cacheVersion: ver,
                  resultCount: fallbackResults.length,
                },
              );
              break;
            }
          }

          if (fallbackResults.length > 0) {
            finish({
              type: "final",
              results: fallbackResults,
              fromCache: true,
            });
            after(() => countStreamSearch(from, to));
          } else {
            // No cache, send error
            finish({
              type: "error",
              message: "Search failed and no cached results available",
              partialSent,
            });
          }
        } else {
          // Partial already sent, just notify of error
          finish({
            type: "error",
            message: "Search failed",
            partialSent: true,
          });
        }
      }
    },
    cancel: stop,
  });

  const responseTime = Date.now() - _t0;
  return new Response(stream, {
    headers: {
      "Content-Type":    "text/event-stream",
      "Cache-Control":   "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      "Connection":      "keep-alive",
      "X-Request-Id":    requestId,
      "X-Response-Time": `${responseTime}ms`,
    },
  });
}
