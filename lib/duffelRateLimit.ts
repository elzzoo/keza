import "server-only";
import { redis } from "@/lib/redis";
import { DUFFEL_RPM } from "@/lib/config";

// ─── Shared Duffel request budget ────────────────────────────────────────────
// Duffel limits offer requests per API token over a fixed 60s window and
// answers 429 once the window is spent (headers: ratelimit-limit,
// ratelimit-remaining, ratelimit-reset). Every serverless instance shares the
// same token, so the budget is counted in Redis, per clock minute.
//
// Every attempt counts, including attempts we abort on timeout: Duffel still
// receives them.
//
// Failure mode: if Redis is unavailable the limiter fails open (Duffel's own
// 429 then remains the last line of defence).

const SLOT_KEY_PREFIX = "duffel:rl:";
const BLOCKED_UNTIL_KEY = "duffel:rl:blocked_until";
const WINDOW_MS = 60_000;
const WINDOW_SAFETY_MS = 250;
const DEFAULT_BLOCK_MS = 60_000;
const MAX_BLOCK_MS = 120_000;

export interface DuffelSlotOptions {
  /** How long the caller may wait for a slot. 0 = never wait (user search). */
  maxWaitMs?: number;
  /** Test hooks. */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export function duffelRequestsPerMinute(): number {
  if (!Number.isFinite(DUFFEL_RPM)) return 25;
  return Math.min(60, Math.max(5, DUFFEL_RPM));
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function readBlockedUntil(): Promise<number> {
  try {
    const value = await redis.get<unknown>(BLOCKED_UNTIL_KEY);
    const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

/**
 * Reserve one Duffel request in the current minute.
 * Resolves true when the caller may send the request, false when no slot is
 * available within `maxWaitMs` (the caller should then skip Duffel).
 */
export async function acquireDuffelSlot(options: DuffelSlotOptions = {}): Promise<boolean> {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? defaultSleep;
  const deadline = now() + Math.max(0, options.maxWaitMs ?? 0);
  const limit = duffelRequestsPerMinute();

  try {
    for (;;) {
      const blockedUntil = await readBlockedUntil();
      if (blockedUntil > now()) {
        if (blockedUntil > deadline) return false;
        await sleep(blockedUntil - now());
        continue;
      }

      const minute = Math.floor(now() / WINDOW_MS);
      const key = `${SLOT_KEY_PREFIX}${minute}`;
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, 120);
      }
      // safeIncr returns 0 when Redis is down: fail open.
      if (count <= limit) return true;

      const nextWindow = (minute + 1) * WINDOW_MS + WINDOW_SAFETY_MS;
      if (nextWindow > deadline) return false;
      await sleep(nextWindow - now());
    }
  } catch {
    // Redis client missing or misconfigured: never block search on the limiter.
    return true;
  }
}

/**
 * Parse when Duffel's current rate-limit window ends.
 * Duffel sends `ratelimit-reset` as an HTTP date; `retry-after` (seconds) is
 * kept as a fallback. Returns an epoch in ms, or null when neither is usable.
 */
export function parseDuffelRateLimitReset(headers: Headers, nowMs: number = Date.now()): number | null {
  const reset = headers.get("ratelimit-reset");
  if (reset) {
    const asDate = Date.parse(reset);
    if (Number.isFinite(asDate)) return asDate;
    const asNumber = Number(reset);
    if (Number.isFinite(asNumber) && asNumber > 0) {
      // Some APIs send seconds-until-reset, others an epoch in seconds.
      return asNumber > 1_000_000_000 ? asNumber * 1000 : nowMs + asNumber * 1000;
    }
  }
  const retryAfter = headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return nowMs + seconds * 1000;
    const asDate = Date.parse(retryAfter);
    if (Number.isFinite(asDate)) return asDate;
  }
  return null;
}

/** Make every caller wait until `untilMs` before the next Duffel request. */
export async function blockDuffelUntil(untilMs: number | null, nowMs: number = Date.now()): Promise<number> {
  const target = untilMs ?? nowMs + DEFAULT_BLOCK_MS;
  const bounded = Math.min(Math.max(target, nowMs), nowMs + MAX_BLOCK_MS) + WINDOW_SAFETY_MS;
  const ttlSeconds = Math.max(1, Math.ceil((bounded - nowMs) / 1000) + 5);
  try {
    await redis.set(BLOCKED_UNTIL_KEY, bounded, { ex: ttlSeconds });
  } catch {
    // best effort
  }
  return bounded;
}

export const __testing = { BLOCKED_UNTIL_KEY, SLOT_KEY_PREFIX };
