import { NextResponse } from "next/server";
import { strictRedisGet, strictRedisSet } from "@/lib/redis";
import { MILES_PRICE_MAP } from "@/data/milesPrices";
import { recalibrate, getForexRate } from "@/lib/autoCalibrate";
import { hasCronSecret } from "@/lib/auth";
import { rateLimitResponse } from "@/lib/ratelimit";
import * as Sentry from "@sentry/nextjs";
import { logError } from "@/lib/logger";
import { observeDailyCron } from "@/lib/observedCron";

async function writeCronValue(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  if (await strictRedisSet(key, value, { ex: ttlSeconds }) !== "OK") {
    throw new Error(`Redis write not confirmed: ${key}`);
  }
}

// ─── Daily cron job: fully automatic data refresh ────────────────────────────
// Runs every day at 03:00 UTC (configured in vercel.json)
//
// What it does:
// 1. RECALIBRATE mile values from collected search observations
//    (self-learning: the more users search, the more accurate it gets)
// 2. REFRESH forex rate USD→XOF for CFA display
// 3. SYNC static baselines to Redis (fallback if no observations yet)
// 4. REPORT what changed

async function runDailyCron(request: Request): Promise<NextResponse> {
  const limited = await rateLimitResponse(request, {
    namespace: "api:cron:miles-prices",
    limit: 5,
    windowSeconds: 300,
  });
  if (limited) return limited;

  // Verify CRON_SECRET (Vercel cron sends this automatically)
  if (!hasCronSecret(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  return Sentry.withMonitor("cron-miles-prices", async () => {
  const report: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
  };

  try {
    // ── 1. Auto-recalibrate mile values from search observations ────────────
    // This is the key automation: every search records how much a mile was
    // "worth" for that specific flight. The cron aggregates these observations
    // and adjusts the effective value per mile. No human intervention needed.
    const calibrationResults = await recalibrate();
    report.calibration = {
      programsUpdated: Object.keys(calibrationResults).length,
      details: calibrationResults,
    };

    // ── 2. Refresh forex rate USD → XOF (CFA) ──────────────────────────────
    const forexRate = await getForexRate();
    report.forex = { usdToXof: forexRate };

    // ── 3. Ensure all programs have a value in Redis ────────────────────────
    // If a program has no observations yet, sync static baseline so Redis
    // always has a value (prevents cold-start issues).
    // Also writes miles:lastUpdated:{program} so getLastUpdated() can report
    // when values were last confirmed by the cron.
    const synced: string[] = [];
    const now = new Date().toISOString();
    const programs = Array.from(MILES_PRICE_MAP.entries());
    for (const [program, staticValue] of programs) {
      const existing = await strictRedisGet<number>(`miles:price:${program}`);
      if (typeof existing !== "number") {
        await writeCronValue(`miles:price:${program}`, staticValue, 7 * 24 * 60 * 60);
        synced.push(program);
      }
      // Always stamp lastUpdated — either we just synced OR recalibration
      // already wrote a fresh value above.  Either way the cron ran today.
      await writeCronValue(`miles:lastUpdated:${program}`, now, 8 * 24 * 60 * 60);
    }
    report.synced = synced;

    // ── 4. Store last-run timestamp ─────────────────────────────────────────
    await writeCronValue("cron:miles-prices:lastRun", now, 48 * 60 * 60);

    report.ok = true;
    return NextResponse.json(report);
  } catch (err) {
    logError("[api/cron/miles-prices] failed", err);
    // Generic error message to prevent information disclosure (ML infrastructure, etc.)
    report.ok = false;
    report.error = "Internal server error";
    return NextResponse.json(report, { status: 500 });
  }
  }, { schedule: { type: "crontab", value: "0 3 * * *" } });
}

export const GET = observeDailyCron("/api/cron/miles-prices", runDailyCron);
