import { NextResponse } from "next/server";
import { observeDailyCron } from "@/lib/observedCron";
import { searchEngine, type SearchParams, type SearchEngineStats } from "@/lib/engine";
import { hasCronSecret } from "@/lib/auth";
import { rateLimitResponse } from "@/lib/ratelimit";
import { logInfo, logWarn, logError } from "@/lib/logger";
import { TOP_ROUTES, getPreWarmDates } from "@/lib/prewarm";

// ─── Daily route pre-warming cron ─────────────────────────────────────────────
// Runs daily (configured in vercel.json).
// Pre-warms top 20 corridors with dates 15-90 days out to keep popular routes
// cached and ready.
//
// Duffel rate limit: every uncached search sends one Duffel offer request.
// Duffel refuses requests past its per-minute budget (429), which is what
// happened on 2026-12-14 when this job fired 5 searches at a time plus a
// re-send on every 2s timeout (~30 requests in under a minute). Now:
//   - at most PREWARM_CONCURRENCY searches run at once;
//   - Duffel calls go through the shared Redis budget (lib/duffelRateLimit),
//     waiting for the next minute instead of being refused;
//   - a longer Duffel timeout and no re-send on timeout, since nobody is
//     waiting on this job;
//   - cached routes return from Redis without calling any provider;
//   - the loop stops before Vercel's maxDuration and reports what was left.

export const maxDuration = 300;

const PREWARM_CONCURRENCY = 2;
const PREWARM_TIME_BUDGET_MS = 270_000;
const PREWARM_DUFFEL_TIMEOUT_MS = 8_000;
const PREWARM_DUFFEL_MAX_WAIT_MS = 65_000;
/** Leave room for the search itself after waiting for a Duffel slot. */
const PREWARM_SEARCH_RESERVE_MS = 15_000;

function validateCronSecret(req: Request): boolean {
  return hasCronSecret(req);
}

export async function POST(request: Request): Promise<NextResponse> {
  // Verify cron secret first before rate limiting (auth before limiting)
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = await rateLimitResponse(request, {
    namespace: "api:cron:prewarm",
    limit: 5,
    windowSeconds: 300,
  });
  if (limited) return limited;

  try {
    logInfo("[cron/prewarm-routes] Starting route pre-warming");

    const dates = getPreWarmDates();
    const prewarmParams: SearchParams[] = [];

    // Build search parameter combinations: each route × first 3 dates
    for (const route of TOP_ROUTES) {
      for (const date of dates.slice(0, 3)) {
        prewarmParams.push({
          from: route.from,
          to: route.to,
          date,
          tripType: "oneway",
          stops: "any",
          cabin: "economy",
          passengers: 1,
          userPrograms: [],
        });
      }
    }

    const startedAt = Date.now();
    let completed = 0;
    let cached = 0;
    let errors = 0;
    let notStarted = 0;
    let next = 0;

    const worker = async () => {
      for (;;) {
        const index = next++;
        if (index >= prewarmParams.length) return;
        const params = prewarmParams[index];

        const budgetLeft = PREWARM_TIME_BUDGET_MS - (Date.now() - startedAt);
        if (budgetLeft <= PREWARM_SEARCH_RESERVE_MS) {
          notStarted++;
          continue;
        }

        const stats: SearchEngineStats = { fromCache: false };
        try {
          await searchEngine(params, `prewarm-${Date.now()}`, stats, {
            duffel: {
              timeoutMs: PREWARM_DUFFEL_TIMEOUT_MS,
              retryOnTimeout: false,
              maxWaitMs: Math.min(PREWARM_DUFFEL_MAX_WAIT_MS, budgetLeft - PREWARM_SEARCH_RESERVE_MS),
            },
          });
          completed++;
          if (stats.fromCache) cached++;
        } catch (err) {
          errors++;
          logWarn(
            `[prewarm] Failed for ${params.from}→${params.to} on ${params.date}`,
            err instanceof Error ? err.message : String(err)
          );
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(PREWARM_CONCURRENCY, prewarmParams.length) }, () => worker())
    );

    // Only an incomplete run deserves a Sentry issue.
    const report = errors > 0 || notStarted > 0 ? logWarn : logInfo;
    report(
      `[cron/prewarm-routes] Completed: ${completed}/${prewarmParams.length} ` +
      `(${cached} already cached, ${errors} errors, ${notStarted} not started, ${Date.now() - startedAt}ms)`
    );

    return NextResponse.json({
      completed,
      cached,
      total: prewarmParams.length,
      errors,
      notStarted,
    });
  } catch (err) {
    logError("[api/cron/prewarm]", err);
    logWarn(
      "[cron/prewarm-routes] Failed",
      err instanceof Error ? err.message : String(err)
    );
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

// Vercel Cron invokes GET; POST remains available for authenticated manual runs.
async function runDailyCron(request: Request): Promise<NextResponse> {
  return POST(request);
}
export const GET = observeDailyCron("/api/cron/prewarm", runDailyCron);
