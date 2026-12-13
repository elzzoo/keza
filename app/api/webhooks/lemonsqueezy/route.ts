import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import {
  verifyLemonWebhook,
  grantPro,
  revokePro,
  markSubscriptionEnded,
  endedSince,
  logSubscriptionEvent,
  lemonWebhookPayloadSchema,
  type LemonWebhookPayload,
} from "@/lib/lemonsqueezy";
import { rateLimitResponse } from "@/lib/ratelimit";
import { sendDiscordAlert } from "@/lib/discord";
import { trackServerEvent } from "@/lib/analytics";
import { trackTrialConversion } from "@/lib/conversionTracking";
import { strictRedisDeleteIfValue, strictRedisGet, strictRedisSet, strictRedisSetIfValue } from "@/lib/redis";

// Short on purpose: a killed invocation must not outlive the sender's last retry.
const CLAIM_TTL_SECONDS = 60;
const PROCESSED_TTL_SECONDS = 7 * 24 * 60 * 60;

// POST /api/webhooks/lemonsqueezy — handle Lemon Squeezy subscription events
export async function POST(req: NextRequest) {
  return Sentry.withMonitor("lemonsqueezy-webhook", async () => {
    const limited = await rateLimitResponse(req, {
      namespace: "api:webhooks:lemonsqueezy",
      limit: 5,
      windowSeconds: 300,
    });
    if (limited) return limited;

    const signature = req.headers.get("x-signature") ?? "";
    const rawBody = await req.text();

    // Verify signature
    if (!verifyLemonWebhook(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    let payload: LemonWebhookPayload;
    try {
      const parsed = JSON.parse(rawBody);
      payload = lemonWebhookPayloadSchema.parse(parsed);
    } catch (err) {
      Sentry.captureException(err, {
        tags: { route: "lemonsqueezy-webhook", stage: "payload-parse" },
      });
      return NextResponse.json({ error: "Invalid payload structure" }, { status: 400 });
    }

    const eventName = payload.meta.event_name;
    const subscriptionId = payload.data.id;
    const status = payload.data.attributes.status;
    const updatedAt = payload.data.attributes.updated_at;

    // Resolve email: prefer custom_data (set at checkout), fallback to user_email
    const email =
      payload.meta.custom_data?.keza_email ??
      payload.data.attributes.user_email;

    if (!email) {
      return NextResponse.json({ error: "No email in payload" }, { status: 400 });
    }

    // The signed payload has no delivery ID. Hash its bytes without storing private data.
    const eventKey = `keza:lemon:webhook:${createHash("sha256").update(rawBody).digest("hex")}`;
    const owner = `pending:${randomUUID()}`;
    let claimed = false;
    try {
      claimed = await strictRedisSet(eventKey, owner, { nx: true, ex: CLAIM_TTL_SECONDS }) === "OK";
      if (!claimed) {
        if (await strictRedisGet(eventKey) === "processed") {
          return NextResponse.json({ ok: true });
        }
        // A concurrent delivery can still fail. Ask Lemon Squeezy to retry.
        return NextResponse.json({ error: "Webhook processing in progress" }, { status: 503 });
      }

      switch (eventName) {
        case "subscription_created":
        case "subscription_resumed":
          if (await endedSince(subscriptionId, updatedAt)) break;
          await grantPro(email, subscriptionId);
          logSubscriptionEvent("created", { subscriptionId });
          trackServerEvent("Pro Subscription Created", {
            subscription_id: subscriptionId,
            email,
          }).catch(() => {});

          // Track trial-to-paying conversion
          try {
            const source = (
              payload.meta.custom_data as Record<string, string> | undefined
            )?.keza_source || "other";
            await trackTrialConversion(email, "PRO", source);
          } catch (err) {
            // Don't let conversion tracking errors block subscription grant
            Sentry.captureException(err, {
              tags: { stage: "trial-conversion-tracking" },
            });
          }

          sendDiscordAlert("", [
            {
              title: "💎 Nouveau Pro — " + email,
              description: `Subscription \`${subscriptionId}\` activée.`,
              color: 0xf59e0b,
              footer: { text: "Lemon Squeezy webhook" },
              timestamp: new Date().toISOString(),
            },
          ]).catch(() => {});
          break;

        case "subscription_updated":
          // Active stays Pro, cancelled/expired lose Pro
          if (status === "active") {
            if (await endedSince(subscriptionId, updatedAt)) break;
            await grantPro(email, subscriptionId);
            logSubscriptionEvent("updated", { subscriptionId, status });
          } else if (status === "cancelled" || status === "expired") {
            await markSubscriptionEnded(subscriptionId, updatedAt);
            if (!await revokePro(email, subscriptionId)) break;
            logSubscriptionEvent("updated", { subscriptionId, status });
          }
          break;

        case "subscription_cancelled":
        case "subscription_expired":
          await markSubscriptionEnded(subscriptionId, updatedAt);
          if (!await revokePro(email, subscriptionId)) break;
          logSubscriptionEvent("cancelled", { subscriptionId, eventName });
          trackServerEvent("Pro Subscription Cancelled", {
            subscription_id: subscriptionId,
            email,
          }).catch(() => {});
          sendDiscordAlert("", [
            {
              title: "❌ Pro annulé — " + email,
              description: `Subscription \`${subscriptionId}\` annulée (${eventName}).`,
              color: 0xef4444,
              footer: { text: "Lemon Squeezy webhook" },
              timestamp: new Date().toISOString(),
            },
          ]).catch(() => {});
          break;

        case "subscription_paused":
          await markSubscriptionEnded(subscriptionId, updatedAt);
          if (!await revokePro(email, subscriptionId)) break;
          logSubscriptionEvent("cancelled", { subscriptionId, eventName });
          break;

        default:
          // Unknown event — ignore silently
          break;
      }

      if (!await strictRedisSetIfValue(eventKey, owner, "processed", PROCESSED_TTL_SECONDS)) {
        throw new Error("Could not confirm webhook processing");
      }
    } catch (err) {
      if (claimed) {
        try {
          await strictRedisDeleteIfValue(eventKey, owner);
        } catch (releaseError) {
          Sentry.captureException(releaseError, {
            tags: { route: "lemonsqueezy-webhook", stage: "release-claim" },
            extra: { subscriptionId },
          });
        }
      }
      Sentry.captureException(err, {
        tags: { route: "lemonsqueezy-webhook", eventName },
        extra: { subscriptionId },
      });
      return NextResponse.json({ error: "Unable to persist subscription state" }, { status: 503 });
    }

    return NextResponse.json({ ok: true });
  });
}
