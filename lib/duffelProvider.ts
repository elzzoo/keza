import { hasCompleteSegments } from "./engine/types";
import "server-only";
import { iataToAirline, VIRTUAL_IATA_CODES } from "./iataAirlines";
import type { NormalizedFlight } from "./promotions/engine";
import type { PriceConversion } from "./engine/types";
import { redis } from "@/lib/redis";
import { logError, logInfo, logWarn } from "@/lib/logger";
import { roundPrice } from "@/lib/roundPrice";
import { DUFFEL_TIMEOUT_MS } from "@/lib/config";
import { sanitizeProviderErrorBody } from "@/lib/providerErrorSanitizer";
import { acquireDuffelSlot, blockDuffelUntil, parseDuffelRateLimitReset } from "@/lib/duffelRateLimit";

const DUFFEL_ERROR_TRACKING_KEY = "duffel:errors:1m";

/**
 * Track Duffel error occurrence for alerting.
 * Maintains a rolling 1-minute window of error + total request counts.
 */
async function trackDuffelError(isError: boolean): Promise<void> {
  try {
    const now = Date.now();
    const window_start = now - 60_000; // 1-minute window

    // Get current metrics or initialize
    let metrics = await redis.get<{ window_start: number; error_count: number; total_count: number }>(
      DUFFEL_ERROR_TRACKING_KEY
    );

    // Reset if window expired
    if (!metrics || metrics.window_start < window_start) {
      metrics = { window_start: now, error_count: 0, total_count: 0 };
    }

    // Increment counters
    metrics.total_count += 1;
    if (isError) metrics.error_count += 1;

    // Write back with 2-minute TTL (window + buffer)
    await redis.setex(DUFFEL_ERROR_TRACKING_KEY, 120, JSON.stringify(metrics));
  } catch (err) {
    // Silently ignore tracking errors to avoid breaking search
    logWarn(`[duffel] error tracking failed: ${String(err)}`);
  }
}

type Cabin = "economy" | "premium" | "business" | "first";

const DUFFEL_BASE = "https://api.duffel.com";
const DUFFEL_TIMEOUT = DUFFEL_TIMEOUT_MS;  // Configurable via env var (default 2000ms)
const MAX_RETRIES = 1;     // 1 retry max (total worst-case: 4s + 200ms + 4s = 8.2s)
const RETRY_BACKOFF_MS = [200, 500] as const; // fast retry on timeout (fail-fast improves p95)

/** Map Xalifly cabin names to Duffel cabin class values */
const CABIN_MAP: Record<Cabin, string> = {
  economy:  "economy",
  premium:  "premium_economy",
  business: "business",
  first:    "first",
};

/**
 * Hardcoded fallback exchange rates to USD.
 * Used when the live Redis cache (populated by /api/forex) is unavailable.
 * The live rates (forex:usd:all key) are stored as units-per-USD, so we
 * invert them here to get USD-per-unit.
 */
const FX_FALLBACK_TO_USD: Record<string, number> = {
  USD: 1.00,
  EUR: 1.08,
  GBP: 1.27,
  XOF: 0.00165, // West African CFA franc
  CAD: 0.73,
  AUD: 0.65,
  CHF: 1.12,
  JPY: 0.0066,
  MAD: 0.10,
  NGN: 0.00065,
};

const FX_MEMORY_TTL_MS = 5 * 60_000;
let liveRatesCache: { rates: Record<string, number>; loadedAt: number } | undefined;

/**
 * Read rates written by the forex endpoint, with a short in-process cache.
 */
async function getFxRates(): Promise<{ rates: Record<string, number>; loadedAt: number }> {
  if (liveRatesCache && Date.now() - liveRatesCache.loadedAt < FX_MEMORY_TTL_MS) return liveRatesCache;
  try {
    const fromUsd = await redis.get<Record<string, number>>("forex:usd:all");
    if (fromUsd && typeof fromUsd === "object" && Object.keys(fromUsd).length > 5) {
      const rates: Record<string, number> = { USD: 1 };
      for (const [code, rate] of Object.entries(fromUsd)) {
        if (Number.isFinite(rate) && rate > 0) rates[code] = 1 / rate;
      }
      liveRatesCache = { rates, loadedAt: Date.now() };
      return liveRatesCache;
    }
  } catch {
    // Fall back to indicative rates until Redis recovers.
  }
  return { rates: FX_FALLBACK_TO_USD, loadedAt: Date.now() };
}

async function convertPrice(amount: string | number, currency: string): Promise<{
  priceUsd: number;
  conversion?: PriceConversion;
} | null> {
  const originalAmount = Number(amount);
  const code = currency.toUpperCase();
  if (code === "USD") return { priceUsd: roundPrice(originalAmount) };
  const { rates, loadedAt } = await getFxRates();
  const rateToUsd = rates[code] ?? FX_FALLBACK_TO_USD[code];
  if (!rateToUsd) return null;
  return {
    priceUsd: roundPrice(originalAmount * rateToUsd),
    conversion: { originalAmount, currency: code, rateToUsd, rateLoadedAt: new Date(loadedAt).toISOString() },
  };
}

export async function toUsd(amount: string | number, currency: string): Promise<number | null> {
  return (await convertPrice(amount, currency))?.priceUsd ?? null;
}

// ─── Duffel response types ────────────────────────────────────────────────────

interface DuffelCarrier {
  iata_code?: string;
}

interface DuffelSegment {
  operating_carrier?: DuffelCarrier;
  marketing_carrier?: DuffelCarrier;
  marketing_carrier_flight_number?: string;
  origin?: { iata_code?: string };
  destination?: { iata_code?: string };
  departing_at?: string;
  arriving_at?: string;
  stops?: unknown[];
}

interface DuffelSlice {
  segments?: DuffelSegment[];
  duration?: string; // ISO 8601 e.g. "PT6H30M"
}

interface DuffelOffer {
  id: string;
  /** false when the offer comes from Duffel's test environment (synthetic flights and prices). */
  live_mode?: boolean;
  total_amount?: string;
  total_currency?: string;
  slices?: DuffelSlice[];
}

interface DuffelOfferRequestResponse {
  data?: {
    id?: string;
    offers?: DuffelOffer[];
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Duffel test offers are invented (flights that do not exist, random prices).
 * They must never reach users as provider fares. Kept outside production so
 * local development and tests can still use a test key.
 */
export function shouldDropTestOffer(offer: { live_mode?: boolean }, env: NodeJS.ProcessEnv = process.env): boolean {
  if (offer.live_mode !== false) return false;
  if (env.DUFFEL_ALLOW_TEST_OFFERS === "true") return false;
  return env.NODE_ENV === "production";
}

/** Parse ISO 8601 duration string to minutes (e.g. "PT6H30M" → 390) */
export function parseDurationMinutes(iso: string): number {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?/);
  if (!match) return 0;
  return (Number(match[1] ?? 0) * 60) + Number(match[2] ?? 0);
}

export function sanitizeDuffelErrorBody(body: string): string {
  return sanitizeProviderErrorBody(body);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Fetch flights from Duffel for a single one-way leg.
 * Returns an empty array on any error — caller falls back to Travelpayouts only.
 *
 * @param from  IATA origin code
 * @param to    IATA destination code
 * @param date  Departure date YYYY-MM-DD
 * @param cabin Cabin class (defaults to economy)
 * @param passengers Number of adults (defaults to 1)
 */
export interface DuffelFetchOptions {
  /** Per-attempt timeout. Defaults to DUFFEL_TIMEOUT_MS (user-search budget). */
  timeoutMs?: number;
  /** Re-send once after a timeout or 5xx. Default true. */
  retryOnTimeout?: boolean;
  /**
   * How long the caller can wait for a free slot in the shared Duffel budget,
   * and for Duffel's window to reset after a 429. 0 (default) = never wait:
   * user searches skip Duffel and keep Travelpayouts/Amadeus results.
   */
  maxWaitMs?: number;
}

/** Keep a few requests in reserve: past this, everyone waits for the reset. */
const RATELIMIT_REMAINING_FLOOR = 2;

export async function fetchFromDuffel(
  from: string,
  to: string,
  date: string,
  cabin: Cabin = "economy",
  passengers = 1,
  options: DuffelFetchOptions = {},
): Promise<NormalizedFlight[]> {
  const apiKey = process.env.DUFFEL_API_KEY;
  if (!apiKey || apiKey === "xxx") {
    // Not configured — silently skip, Travelpayouts will handle it
    return [];
  }
  // A test key only returns test offers. Where those are dropped, calling Duffel
  // would spend the rate limit and the search's time budget for nothing.
  if (apiKey.startsWith("duffel_test_") && shouldDropTestOffer({ live_mode: false })) {
    return [];
  }

  const startMs = Date.now();
  const passengerList = Array.from({ length: Math.min(passengers, 9) }, () => ({
    type: "adult",
  }));

  const requestBody = {
    data: {
      slices: [{ origin: from.toUpperCase(), destination: to.toUpperCase(), departure_date: date }],
      passengers: passengerList,
      cabin_class: CABIN_MAP[cabin],
      return_offers: true,
      max_connections: 2,
    },
  };

  const timeoutMs = options.timeoutMs ?? DUFFEL_TIMEOUT;
  const maxRetries = options.retryOnTimeout === false ? 0 : MAX_RETRIES;
  const waitDeadline = startMs + Math.max(0, options.maxWaitMs ?? 0);
  const remainingWaitMs = () => Math.max(0, waitDeadline - Date.now());

  // Helper: single attempt with its own abort controller
  async function attemptFetch(): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const r = await fetch(`${DUFFEL_BASE}/air/offer_requests`, {
        method:  "POST",
        headers: {
          Authorization:    `Bearer ${apiKey}`,
          "Content-Type":   "application/json",
          "Duffel-Version": "v2",
          Accept:           "application/json",
        },
        body:   JSON.stringify(requestBody),
        signal: controller.signal,
      });
      clearTimeout(timer);
      return r;
    } catch (e) {
      clearTimeout(timer);
      throw e;
    }
  }

  try {
    let res: Response | null = null;
    let lastErr: unknown;
    let rateLimitRetried = false;

    sendLoop: for (;;) {
      res = null;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        // Every attempt spends one request of the shared per-minute budget,
        // including attempts that end in our own timeout.
        const slot = await acquireDuffelSlot({ maxWaitMs: remainingWaitMs() });
        if (!slot) {
          logWarn(`[duffel] request budget spent for this minute, skipping ${from}→${to}`);
          return [];
        }
        try {
          res = await attemptFetch();
          // Don't retry on 4xx (client errors) — only on network failures or 5xx
          if (res.ok || (res.status >= 400 && res.status < 500)) break;
          // 5xx: retry
          lastErr = new Error(`[duffel] ${res.status}`);
        } catch (err) {
          lastErr = err;
          const name = (err as Error).name;
          if (name === "AbortError") {
            logWarn(`[duffel] timeout attempt ${attempt + 1} for ${from}→${to}`);
          }
        }
        if (attempt < maxRetries) {
          await new Promise(r => setTimeout(r, RETRY_BACKOFF_MS[attempt] ?? 1200));
        }
      }

      if (!res) throw lastErr;

      // Some test doubles and proxies return no headers object at all.
      const headers = res.headers ?? new Headers();
      const rlLimit = headers.get("ratelimit-limit");
      const rlRemaining = headers.get("ratelimit-remaining");
      const rlReset = headers.get("ratelimit-reset");
      const rlContext = `limit=${rlLimit ?? "?"} remaining=${rlRemaining ?? "?"} reset=${rlReset ?? "?"}`;

      if (res.status === 429) {
        const resetAt = await blockDuffelUntil(parseDuffelRateLimitReset(headers));
        const waitMs = resetAt - Date.now();
        if (!rateLimitRetried && waitMs <= remainingWaitMs()) {
          rateLimitRetried = true;
          logWarn(`[duffel] 429 for ${from}→${to} (${rlContext}), waiting ${waitMs}ms for the window to reset`);
          await res.text().catch(() => "");
          await new Promise(r => setTimeout(r, Math.max(0, waitMs)));
          continue sendLoop;
        }
      } else if (rlRemaining !== null) {
        const remaining = Number(rlRemaining);
        if (Number.isFinite(remaining) && remaining <= RATELIMIT_REMAINING_FLOOR) {
          logWarn(`[duffel] rate-limit window nearly spent (${rlContext}), pausing Duffel calls until reset`);
          await blockDuffelUntil(parseDuffelRateLimitReset(headers));
        }
      }
      break;
    }

    if (!res) throw lastErr;

    // Track timing metrics
    const elapsedMs = Date.now() - startMs;
    if (res.ok) {
      logInfo(`[duffel] latency ${elapsedMs}ms for ${from}→${to}`);
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      // Sanitize error body to avoid leaking API keys or sensitive data.
      const sanitized = sanitizeDuffelErrorBody(body);
      logError(`[duffel] ${res.status} for ${from}→${to}: ${sanitized}`);
      // Check for 429 rate limiting
      if (res.status === 429) {
        logWarn(
          `[duffel] rate limited for ${from}→${to} (limit=${res.headers?.get("ratelimit-limit") ?? "?"} ` +
          `remaining=${res.headers?.get("ratelimit-remaining") ?? "?"} reset=${res.headers?.get("ratelimit-reset") ?? "?"})`
        );
        const retryAfter = res.headers.get("retry-after");
        if (retryAfter) {
          logWarn(`[duffel] rate limited (retry after ${retryAfter}s), falling back to Travelpayouts`);
        }
      }
      await trackDuffelError(true);
      return [];
    }

    let json: unknown;
    try {
      json = await res.json();
    } catch {
      logError(`[duffel] invalid JSON response for ${from}→${to}`);
      await trackDuffelError(true);
      return [];
    }

    // Validate response structure
    if (!json || typeof json !== "object" || !("data" in json)) {
      logWarn(`[duffel] invalid response structure for ${from}→${to}: missing data field`);
      await trackDuffelError(true);
      return [];
    }

    const data = (json as DuffelOfferRequestResponse).data;
    if (!Array.isArray(data?.offers)) {
      logWarn(`[duffel] invalid response structure for ${from}→${to}: offers is not an array`);
      await trackDuffelError(true);
      return [];
    }

    const offers = data.offers.filter((o) => !(o && shouldDropTestOffer(o)));
    if (offers.length < data.offers.length) {
      logInfo(`[duffel] dropped ${data.offers.length - offers.length} test-mode offers for ${from}→${to}`);
    }
    if (offers.length === 0) return [];

    const flights: NormalizedFlight[] = [];

    for (const offer of offers.slice(0, 30)) {
      // Validate offer structure
      if (!offer || typeof offer !== "object" || !offer.id) {
        logWarn(`[duffel] skipping malformed offer for ${from}→${to}`);
        continue;
      }

      const quote = await convertPrice(offer.total_amount ?? "0", offer.total_currency ?? "USD");
      if (!quote || !Number.isFinite(quote.priceUsd) || quote.priceUsd <= 0) continue;

      const slices = offer.slices;
      if (!Array.isArray(slices) || slices.length === 0) {
        logWarn(`[duffel] offer ${offer.id} has no valid slices for ${from}→${to}`);
        continue;
      }

      const slice = slices[0];
      if (!slice || typeof slice !== "object") continue;

      const segments = slice.segments ?? [];
      const stops = Math.max(0, segments.length - 1);

      // Prefer operating carrier, fall back to marketing carrier.
      // Collect ALL unique resolved airline names across all segments.
      const resolvedAirlines: string[] = [];
      for (const seg of segments) {
        const code = seg?.operating_carrier?.iata_code ?? seg?.marketing_carrier?.iata_code;
        if (!code) continue;
        const name = iataToAirline(code);
        // name === null means ZZ/YP/ZG virtual code — skip silently
        if (name && !resolvedAirlines.includes(name)) resolvedAirlines.push(name);
      }
      // Fallback: use first segment code as-is when ALL segments were unresolved.
      // Skip virtual/unresolved codes (ZZ, YP, ZG, DM, Z0, NI) even in fallback
      // — better to skip the offer than display a raw unintelligible code.
      // Uses VIRTUAL_IATA_CODES from iataAirlines.ts (module-level, not re-allocated here).
      if (resolvedAirlines.length === 0) {
        const firstCode = segments[0]?.operating_carrier?.iata_code ?? segments[0]?.marketing_carrier?.iata_code;
        if (firstCode && !VIRTUAL_IATA_CODES.has(firstCode.toUpperCase())) {
          resolvedAirlines.push(firstCode.toUpperCase());
        }
      }

      // Duration: use Duffel's pre-computed slice duration when available
      let duration: number | undefined;
      if (slice.duration) {
        const mins = parseDurationMinutes(slice.duration);
        if (mins > 0) duration = mins;
      } else if (segments.length > 0) {
        const first = segments[0];
        const last  = segments[segments.length - 1];
        if (first?.departing_at && last?.arriving_at) {
          const diff = new Date(last.arriving_at).getTime() - new Date(first.departing_at).getTime();
          if (diff > 0) duration = Math.round(diff / 60_000);
        }
      }

      // Skip offers where we cannot identify any airline (all-virtual segments)
      if (resolvedAirlines.length === 0) continue;

      const identifiedSegments = segments.map((segment) => {
        const carrier = segment.marketing_carrier?.iata_code;
        const number = segment.marketing_carrier_flight_number;
        return {
          flightNumber: carrier && number ? `${carrier}${number}` : "",
          from: segment.origin?.iata_code ?? "",
          to: segment.destination?.iata_code ?? "",
          departure: segment.departing_at ?? "",
        };
      });
      const flight: NormalizedFlight = {
        from,
        to,
        // Duffel totals the whole party; fares are carried per traveller.
        price:    quote.priceUsd / passengerList.length,
        airlines: resolvedAirlines,
        stops,
        ...(hasCompleteSegments(identifiedSegments) ? { segments: identifiedSegments } : {}),
      };
      if (duration && duration > 0) flight.duration = duration;
      if (quote.conversion) flight.priceConversion = quote.conversion;
      flights.push(flight);
    }

    // Deduplicate by (sorted airlines, stops) — keep cheapest
    const best = new Map<string, NormalizedFlight>();
    for (const f of flights) {
      const key = `${[...f.airlines].sort().join(",")}::${f.stops ?? 0}`;
      const existing = best.get(key);
      if (!existing || f.price < existing.price) best.set(key, f);
    }

    await trackDuffelError(false);
    return Array.from(best.values());

  } catch (err) {
    const name = (err as Error).name;
    if (name === "AbortError") {
      logWarn(`[duffel] all attempts timed out (>${DUFFEL_TIMEOUT}ms) for ${from}→${to}`);
    } else {
      logError(`[duffel] unexpected error for ${from}→${to}:`, err);
    }
    await trackDuffelError(true);
    return [];
  }
}
