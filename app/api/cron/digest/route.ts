import { NextRequest, NextResponse } from "next/server";
import { observeDailyCron } from "@/lib/observedCron";
import { claimCronEmail, isSentMarker, confirmCronEmail, releaseRejectedCronEmail } from "@/lib/cronEmailClaim";
import { DefinitiveEmailRejectionError } from "@/lib/emailDeliveryError";
import { createHash } from "node:crypto";
import {
  getAllActiveRoutes,
  getAlertsByRoute,
  updateAlertAfterCheck,
  sendDigestEmail,
  type PriceAlert,
} from "@/lib/alerts";
import { fetchCalendarPrices, CABIN_MULTIPLIER } from "@/lib/engine";
import { hasCronSecret } from "@/lib/auth";
import { rateLimitResponse } from "@/lib/ratelimit";
import { notifyCronSummary } from "@/lib/discord";
import { logError } from "@/lib/logger";
import { trackServerEvent } from "@/lib/analytics";
import * as Sentry from "@sentry/nextjs";
import { redis, strictRedisGet } from "@/lib/redis";
import { DEALS_KEY } from "@/lib/redisKeys";
import type { LiveDeal } from "@/lib/dealsEngine";

// GET /api/cron/digest — send daily/weekly digest emails
// Called by Vercel Cron daily (separate schedule from /api/cron/alerts)
async function runDailyCron(req: NextRequest) {
  const limited = await rateLimitResponse(req, {
    namespace: "api:cron:digest",
    limit: 5,
    windowSeconds: 300,
  });
  if (limited) return limited;

  if (!hasCronSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!process.env.TRAVELPAYOUTS_TOKEN || process.env.TRAVELPAYOUTS_TOKEN === "xxx") {
    return NextResponse.json({ ok: false, error: "Calendar provider unavailable" }, { status: 503 });
  }
  if (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY === "xxx") {
    return NextResponse.json({ ok: false, error: "Email provider unavailable" }, { status: 503 });
  }

  return Sentry.withMonitor("cron-digest", async () => {
  const today = new Date();
  const dayOfWeek = today.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  // Only send weekly digests on Mondays (dayOfWeek === 1)
  const isMonday = dayOfWeek === 1;

  try {
    // Fetch top deals from Redis cache (only used in weekly Monday digest)
    let topDeals: LiveDeal[] = [];
    if (isMonday) {
      try {
        const cached = await redis.get<LiveDeal[]>(DEALS_KEY);
        if (cached && Array.isArray(cached)) {
          // Top 5 USE_MILES deals by ratio (CPP), then top USE_CASH as filler
          const milesDeals = cached
            .filter((d) => d.recommendation === "USE_MILES")
            .sort((a, b) => b.ratio - a.ratio)
            .slice(0, 5);
          topDeals = milesDeals.length >= 3
            ? milesDeals
            : cached.sort((a, b) => b.ratio - a.ratio).slice(0, 5);
        }
      } catch {
        // Non-fatal — digest still goes out without deal section
      }
    }

    const routes = await getAllActiveRoutes({ strictRedisFallback: true });
    const sourceErrors: string[] = [];
    const unpricedRoutes = new Set<string>();
    let alertsUnreadable = false;
    // Recipients whose digest is missing a route today.
    const incomplete = new Set<string>();

    // 1. Batch-fetch alerts for all routes in parallel (avoid sequential fetches)
    const routeToAlerts = await Promise.all(
      routes.map(async (routeKey) => {
        const [from, to] = (routeKey as string).split(":");
        if (!from || !to) return [routeKey, [] as PriceAlert[]];
        try {
          const alerts = await getAlertsByRoute(from, to, { strictRedisFallback: true });
          return [routeKey, alerts];
        } catch {
          sourceErrors.push(`${routeKey}: alerts unavailable`);
          alertsUnreadable = true;
          return [routeKey, [] as PriceAlert[]];
        }
      })
    );

    // 2. Fetch prices only for routes that owe a digest today. One route that
    //    cannot be priced must not block everybody else's email.
    const dueRoutes = routeToAlerts
      .filter(([, alerts]) => (alerts as PriceAlert[]).some(
        (alert) => alert.active && (alert.notifFrequency === "daily" || (alert.notifFrequency === "weekly" && isMonday)),
      ))
      .map(([routeKey]) => routeKey as string);
    const routePrices = new Map<string, number>();
    for (const routeKey of dueRoutes) {
      const [from, to] = (routeKey as string).split(":");
      if (!from || !to) continue;
      try {
        const now = new Date();
        const month1 = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const month2 = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}`;

        const [firstMonth, secondMonth] = await Promise.allSettled([
          fetchCalendarPrices(from, to, month1, { requireProviderSuccess: true }),
          fetchCalendarPrices(from, to, month2, { requireProviderSuccess: true }),
        ]);
        if (firstMonth.status === "rejected" || secondMonth.status === "rejected") {
          sourceErrors.push(`${routeKey}: calendar unavailable`);
          unpricedRoutes.add(routeKey);
          continue;
        }

        const allPrices = [
          ...firstMonth.value.map((day) => day.price),
          ...secondMonth.value.map((day) => day.price),
        ].filter((p) => typeof p === "number" && p > 0);

        if (allPrices.length === 0) continue;
        routePrices.set(routeKey as string, Math.min(...allPrices));
      } catch {
        sourceErrors.push(`${routeKey}: calendar unavailable`);
        unpricedRoutes.add(routeKey as string);
      }
    }

    // 3. Group "daily" and (on Mondays) "weekly" alerts by email
    const byEmail = new Map<string, Array<{ alert: PriceAlert; currentPrice: number }>>();

    for (const [routeKey, alerts] of routeToAlerts) {
      const cheapest = routePrices.get(routeKey as string);
      if (cheapest === undefined) {
        if (unpricedRoutes.has(routeKey as string)) {
          for (const alert of alerts as PriceAlert[]) incomplete.add(alert.email);
        }
        continue;
      }

      for (const alert of alerts as PriceAlert[]) {
        if (!alert.active) continue;

        const freq = alert.notifFrequency ?? "instant";
        // Include daily alerts always; weekly alerts only on Mondays
        if (freq === "instant") continue;
        if (freq === "weekly" && !isMonday) continue;

        // 4. Apply cabin multiplier
        const cabinMultiplier = CABIN_MULTIPLIER[alert.cabin as keyof typeof CABIN_MULTIPLIER] ?? 1.0;
        const adjustedPrice = Math.round(cheapest * cabinMultiplier);

        const existing = byEmail.get(alert.email) ?? [];
        existing.push({ alert, currentPrice: adjustedPrice });
        byEmail.set(alert.email, existing);
      }
    }

    // 5. Send one digest email per email
    let sent = 0;
    let skipped = 0;
    let alreadySent = 0;
    const errors: string[] = [...sourceErrors];

    for (const [email, items] of Array.from(byEmail)) {
      try {
        const recipient = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
        const fullKey = `cron:email:digest:${today.toISOString().slice(0, 10)}:${recipient}`;
        // A partial digest has its own claim, so a replay can still send the complete one.
        const partial = alertsUnreadable || incomplete.has(email);
        if (partial && isSentMarker(await strictRedisGet<unknown>(fullKey))) {
          alreadySent++;
          continue;
        }
        const claimKey = partial ? `${fullKey}:partial` : fullKey;
        const claim = await claimCronEmail(claimKey);
        if (claim.status === "sent") {
          alreadySent++;
          continue;
        }
        if (claim.status === "unresolved") {
          errors.push(`${email}: digest delivery requires reconciliation`);
          continue;
        }

        let ok: boolean;
        try {
          ok = await sendDigestEmail(email, items, isMonday ? topDeals : [], claimKey);
        } catch (error) {
          if (error instanceof DefinitiveEmailRejectionError) {
            await releaseRejectedCronEmail(claimKey, claim.token);
          }
          throw error;
        }
        if (ok) {
          await confirmCronEmail(claimKey, claim.token);
          sent++;
          // 6. Batch-update lastCheckedAt for all alerts in parallel
          const updates = await Promise.allSettled(
            items.map(({ alert, currentPrice }) =>
              updateAlertAfterCheck(alert.id, currentPrice, true, { requireConfirmedWrite: true })
            )
          );
          const failedUpdates = updates.filter((update) => update.status === "rejected").length;
          if (failedUpdates > 0) {
            errors.push(`${email}: ${failedUpdates} alert update(s) failed after delivery`);
          }
          trackServerEvent("Digest Sent", { email_count: 1 }).catch(() => {});
        } else {
          skipped++;
          errors.push(`${email}: digest email was not accepted`);
        }
      } catch (err) {
        errors.push(`${email}: ${(err as Error).message}`);
      }
    }

    // 7. Discord summary (fire-and-forget)
    notifyCronSummary({ routes: routes.length, checked: byEmail.size, notified: sent, errors }).catch(() => {});

    return NextResponse.json({
      ok: errors.length === 0,
      routes: routes.length,
      totalEmails: byEmail.size,
      sent,
      skipped,
      alreadySent,
      errors: errors.length > 0 ? errors : undefined,
      ts: new Date().toISOString(),
    }, { status: sourceErrors.length > 0 ? 503 : 200 });
  } catch (err) {
    logError("[cron/digest] fatal", err);
    return NextResponse.json(
      { ok: false, error: (err as Error).message },
      { status: 500 }
    );
  }
  }, { schedule: { type: "crontab", value: "0 10 * * *" } });
}
export const GET = observeDailyCron("/api/cron/digest", runDailyCron);
