import { NextRequest, NextResponse } from "next/server";
import { observeDailyCron } from "@/lib/observedCron";
import { claimCronEmail, confirmCronEmail, isSentMarker, releaseRejectedCronEmail } from "@/lib/cronEmailClaim";
import { DefinitiveEmailRejectionError } from "@/lib/emailDeliveryError";
import {
  getAllActiveRoutes,
  getAlertsByRoute,
  sendOnboardingJ3Email,
  sendOnboardingJ7Email,
} from "@/lib/alerts";
import { fetchCalendarPrices, CABIN_MULTIPLIER } from "@/lib/engine";
import { hasCronSecret } from "@/lib/auth";
import { rateLimitResponse } from "@/lib/ratelimit";
import { strictRedisGet } from "@/lib/redis";
import { logError } from "@/lib/logger";
import * as Sentry from "@sentry/nextjs";

// GET /api/cron/onboarding — send J3 and J7 onboarding emails
// Called by Vercel Cron daily at 11am UTC (after digest at 10am)
async function runDailyCron(req: NextRequest) {
  const limited = await rateLimitResponse(req, {
    namespace: "api:cron:onboarding",
    limit: 5,
    windowSeconds: 300,
  });
  if (limited) return limited;

  if (!hasCronSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY === "xxx") {
    return NextResponse.json({ ok: false, error: "Email provider unavailable" }, { status: 503 });
  }

  return Sentry.withMonitor("cron-onboarding", async () => {
  let j3Sent = 0;
  let j7Sent = 0;
  const errors: string[] = [];

  try {
    const routes = await getAllActiveRoutes({ strictRedisFallback: true });

    for (const routeKey of routes) {
      const [from, to] = (routeKey as string).split(":");
      if (!from || !to) continue;

      const alerts = await getAlertsByRoute(from, to, { strictRedisFallback: true });

      for (const alert of alerts) {
        if (!alert.active) continue;

        const ageHours =
          (Date.now() - new Date(alert.createdAt).getTime()) / 3600000;

        // One extra day of catch-up so a moved or missed run never skips a step;
        // the delivery claim prevents a second send.
        const isJ3Window = ageHours >= 60 && ageHours < 108;
        const isJ7Window = ageHours >= 156 && ageHours < 204;

        if (!isJ3Window && !isJ7Window) continue;

        try {
          if (isJ3Window) {
            const j3Key = `keza:onboarding:${alert.id}:j3`;
            const existingClaim = await strictRedisGet<unknown>(j3Key);
            if (isSentMarker(existingClaim)) continue;
            if (existingClaim !== null) {
              errors.push(`${alert.id}: J3 delivery requires reconciliation`);
              continue;
            }

            // Fetch current price for J3 email
            let currentPrice: number | null = null;
            try {
              const now = new Date();
              const month1 = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
              const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
              const month2 = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}`;

              const [prices1, prices2] = await Promise.all([
                fetchCalendarPrices(from, to, month1).catch(() => []),
                fetchCalendarPrices(from, to, month2).catch(() => []),
              ]);

              const allPrices = [
                ...prices1.map((day) => day.price),
                ...prices2.map((day) => day.price),
              ].filter((p) => typeof p === "number" && p > 0);

              if (allPrices.length > 0) {
                const cheapest = Math.min(...allPrices);
                const cabinMultiplier = CABIN_MULTIPLIER[alert.cabin as keyof typeof CABIN_MULTIPLIER] ?? 1.0;
                currentPrice = Math.round(cheapest * cabinMultiplier);
              }
            } catch {
              // proceed with null price
            }

            const claim = await claimCronEmail(j3Key);
            if (claim.status === "sent") continue;
            if (claim.status === "unresolved") {
              errors.push(`${alert.id}: J3 delivery requires reconciliation`);
              continue;
            }

            let ok: boolean;
            try {
              ok = await sendOnboardingJ3Email(alert, currentPrice, j3Key);
            } catch (error) {
              if (error instanceof DefinitiveEmailRejectionError) {
                await releaseRejectedCronEmail(j3Key, claim.token);
              }
              throw error;
            }
            if (ok) {
              await confirmCronEmail(j3Key, claim.token);
              j3Sent++;
            } else {
              errors.push(`${alert.id}: J3 email was not accepted`);
            }
          }

          if (isJ7Window) {
            const j7Key = `keza:onboarding:${alert.id}:j7`;
            const claim = await claimCronEmail(j7Key);
            if (claim.status === "sent") continue;
            if (claim.status === "unresolved") {
              errors.push(`${alert.id}: J7 delivery requires reconciliation`);
              continue;
            }

            let ok: boolean;
            try {
              ok = await sendOnboardingJ7Email(alert, j7Key);
            } catch (error) {
              if (error instanceof DefinitiveEmailRejectionError) {
                await releaseRejectedCronEmail(j7Key, claim.token);
              }
              throw error;
            }
            if (ok) {
              await confirmCronEmail(j7Key, claim.token);
              j7Sent++;
            } else {
              errors.push(`${alert.id}: J7 email was not accepted`);
            }
          }
        } catch (err) {
          errors.push(`${alert.id}: ${(err as Error).message}`);
        }
      }
    }

    return NextResponse.json({
      ok: errors.length === 0,
      j3Sent,
      j7Sent,
      errors: errors.length > 0 ? errors : undefined,
      ts: new Date().toISOString(),
    });
  } catch (err) {
    logError("[api/cron/onboarding] fatal error", err);
    // Generic error message to prevent information disclosure (database schema, Prisma errors, etc.)
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 }
    );
  }
  }, { schedule: { type: "crontab", value: "0 11 * * *" } });
}
export const GET = observeDailyCron("/api/cron/onboarding", runDailyCron);
