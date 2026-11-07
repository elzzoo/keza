import { NextResponse, type NextRequest } from "next/server";
import { observeDailyCron } from "@/lib/observedCron";
import { claimCronEmail, confirmCronEmail, releaseRejectedCronEmail } from "@/lib/cronEmailClaim";
import { DefinitiveEmailRejectionError, emailProviderError } from "@/lib/emailDeliveryError";
import { createHash } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { Resend } from "resend";
import { hasCronSecret } from "@/lib/auth";
import { logError, logWarn } from "@/lib/logger";
import { rateLimitResponse } from "@/lib/ratelimit";
import {
  REDIS_BACKUP_COUNTS_KEY,
  REDIS_BACKUP_LAST_KEY,
  REDIS_BACKUP_META_KEY,
  REDIS_BACKUP_STATE_TTL_SECONDS,
  buildCriticalRedisBackup,
} from "@/lib/redisBackup";
import { strictRedisSet } from "@/lib/redis";

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL ?? "Xalifly Ops <onboarding@resend.dev>";

export const maxDuration = 10;

async function writeBackupState(key: string, value: unknown): Promise<void> {
  if (await strictRedisSet(key, value, { ex: REDIS_BACKUP_STATE_TTL_SECONDS }) !== "OK") {
    throw new Error(`Backup state write not confirmed: ${key}`);
  }
}

async function runDailyCron(req: NextRequest): Promise<NextResponse> {
  const limited = await rateLimitResponse(req, {
    namespace: "api:cron:redis-backup",
    limit: 3,
    windowSeconds: 3600,
  });
  if (limited) return limited;

  if (!hasCronSecret(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY === "xxx") {
    return NextResponse.json({ ok: false, error: "Email provider unavailable" }, { status: 503 });
  }

  return Sentry.withMonitor("cron-redis-backup", async () => {
    try {
      const backup = await buildCriticalRedisBackup();
      const missingAlertCount = backup.counts.missingPriceAlerts ?? 0;
      const backupWarning = missingAlertCount > 0
        ? `Sauvegarde partielle : ${missingAlertCount} alerte(s) indexée(s) absente(s) de Redis`
        : undefined;
      const to = process.env.ADMIN_BACKUP_EMAIL;
      if (!to) {
        await writeBackupState(
          REDIS_BACKUP_META_KEY,
          { exportedAt: backup.exportedAt, emailed: false, warning: "ADMIN_BACKUP_EMAIL not configured" },
        );
        logWarn("[api/cron/redis-backup] ADMIN_BACKUP_EMAIL is not configured", undefined, {
          counts: backup.counts,
        });
        return NextResponse.json({
          ok: false,
          emailed: false,
          warning: "ADMIN_BACKUP_EMAIL not configured",
          counts: backup.counts,
        }, { status: 503 });
      }

      const recipient = createHash("sha256").update(to.trim().toLowerCase()).digest("hex");
      const claimKey = `cron:email:redis-backup:${backup.exportedAt.slice(0, 10)}:${recipient}`;
      const claim = await claimCronEmail(claimKey);
      if (claim.status === "sent") {
        return NextResponse.json({ ok: true, emailed: true, duplicate: true });
      }
      if (claim.status === "unresolved") {
        return NextResponse.json(
          { ok: false, emailed: false, error: "Backup email delivery requires reconciliation" },
          { status: 503 },
        );
      }

      const json = JSON.stringify(backup, null, 2);
      const filename = `xalifly-redis-backup-${backup.exportedAt.slice(0, 10)}.json`;
      const resend = new Resend(process.env.RESEND_API_KEY);

      const result = await resend.emails.send({
        from: FROM_EMAIL,
        to,
        subject: `Xalifly Redis backup — ${backup.exportedAt.slice(0, 10)}`,
        text: [
          "Attached is the latest critical Redis backup snapshot.",
          "",
          `Exported at: ${backup.exportedAt}`,
          `Redis key prefix: ${backup.redis.keyPrefix ?? "(none)"}`,
          `Environment: ${backup.redis.vercelEnv ?? backup.redis.nodeEnv ?? "unknown"}`,
          `Price alerts: ${backup.counts.priceAlerts}`,
          ...(backupWarning ? [`WARNING: ${missingAlertCount} indexed price alert record(s) missing from Redis; snapshot is partial.`] : []),
          `B2B leads: ${backup.counts.b2bLeads}`,
          `Miles alerts: ${backup.counts.milesAlerts}`,
          `Newsletter subscribers: ${backup.counts.newsletterSubscribers}`,
          `Pro waitlist: ${backup.counts.proWaitlist}`,
        ].join("\n"),
        attachments: [
          {
            filename,
            content: Buffer.from(json).toString("base64"),
          },
        ],
      }, { idempotencyKey: claimKey });
      const deliveryId = (result as { data?: { id?: string } | null }).data?.id;
      if (result.error) {
        if (deliveryId) throw new Error("Email provider returned conflicting delivery status");
        const error = emailProviderError(result.error);
        if (error instanceof DefinitiveEmailRejectionError) {
          await releaseRejectedCronEmail(claimKey, claim.token);
        }
        throw error;
      }
      if (!deliveryId) {
        throw new Error("Email provider returned no delivery ID");
      }

      await confirmCronEmail(claimKey, claim.token);

      await Promise.all([
        writeBackupState(REDIS_BACKUP_LAST_KEY, backup.exportedAt),
        writeBackupState(REDIS_BACKUP_COUNTS_KEY, backup.counts),
      ]);
      await writeBackupState(
        REDIS_BACKUP_META_KEY,
        { exportedAt: backup.exportedAt, emailed: true, emailTo: to, ...(backupWarning ? { warning: backupWarning } : {}) },
      );

      Sentry.captureMessage(backupWarning ? "[cron] Partial Redis backup emailed" : "[cron] Redis backup emailed", {
        level: backupWarning ? "warning" : "info",
        extra: { counts: backup.counts },
      });

      return NextResponse.json({ ok: true, emailed: true, partial: Boolean(backupWarning), warning: backupWarning, counts: backup.counts });
    } catch (err) {
      logError("[api/cron/redis-backup]", err);
      return NextResponse.json({ ok: false, error: "Internal error" }, { status: 500 });
    }
  }, { schedule: { type: "crontab", value: "30 6 * * *" } });
}
export const GET = observeDailyCron("/api/cron/redis-backup", runDailyCron);
