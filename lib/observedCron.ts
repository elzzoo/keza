import "server-only";

import { NextResponse } from "next/server";
import { hasCronSecret } from "@/lib/auth";
import { DAILY_CRON_JOBS } from "@/lib/cronJobs";
import { cronJobKey, cronLastRunKey, recordCronState, type CronJobState } from "@/lib/cronState";
import { strictRedisGet, strictRedisSet } from "@/lib/redis";
import { logWarn } from "@/lib/logger";

type DailyCronPath = (typeof DAILY_CRON_JOBS)[number];

async function succeeded(response: Response): Promise<boolean> {
  if (!response.ok) return false;
  if (!response.headers.get("content-type")?.includes("application/json")) return true;

  try {
    const body = await response.clone().json() as { ok?: boolean; errors?: number | unknown[] };
    if (body.ok === false) return false;
    if (typeof body.errors === "number" && body.errors > 0) return false;
    if (Array.isArray(body.errors) && body.errors.length > 0) return false;
  } catch {
    return false;
  }
  return true;
}

export function observeDailyCron<T extends Request>(
  path: DailyCronPath,
  handler: (request: T) => Promise<Response>,
): (request: T) => Promise<Response> {
  return async (request) => {
    // Unauthorized requests must not change operational health.
    if (!hasCronSecret(request)) return handler(request);

    const startedAt = new Date().toISOString();
    const runId = startedAt.slice(0, 10);
    const key = cronJobKey("daily", runId, path);
    const lockKey = `${key}:lock`;

    try {
      const acquired = await strictRedisSet(lockKey, startedAt, { nx: true, ex: 10 * 60 });
      if (acquired !== "OK") {
        const previous = await strictRedisGet<CronJobState>(key);
        if (previous?.status === "completed") {
          return NextResponse.json({ ok: true, duplicate: true, completed: true, path, runId });
        }
        return NextResponse.json(
          { ok: false, duplicate: true, error: "Cron already running or completed", path, runId },
          { status: 409 },
        );
      }
      // A completed job can outlive its lock if extending the lock failed.
      const previous = await strictRedisGet<CronJobState>(key);
      if (previous?.status === "completed") {
        return NextResponse.json({ ok: true, duplicate: true, completed: true, path, runId });
      }
    } catch (error) {
      logWarn("[observedCron] failed to acquire lock", error instanceof Error ? error.message : String(error), { path });
      return NextResponse.json({ ok: false, error: "Cron lock unavailable" }, { status: 503 });
    }

    const runRecorded = await recordCronState(cronLastRunKey("daily"), {
      runId,
      status: "running",
      startedAt: `${runId}T03:00:00.000Z`,
      jobs: DAILY_CRON_JOBS,
    });
    const jobRecorded = await recordCronState(key, { runId, path, status: "dispatching", startedAt });
    if (!runRecorded || !jobRecorded) {
      return NextResponse.json({ ok: false, error: "Cron state unavailable" }, { status: 503 });
    }

    try {
      const response = await handler(request);
      const completed = await succeeded(response);
      const finalRecorded = await recordCronState(key, {
        runId,
        path,
        status: completed ? "completed" : "rejected",
        statusCode: response.status,
        startedAt,
        finishedAt: new Date().toISOString(),
      });
      if (!finalRecorded) {
        return NextResponse.json({ ok: false, error: "Cron result not recorded" }, { status: 503 });
      }
      if (completed) {
        await strictRedisSet(lockKey, startedAt, { ex: 26 * 60 * 60 }).catch((error) => {
          logWarn("[observedCron] failed to extend lock", error instanceof Error ? error.message : String(error), { path });
        });
      }
      return response;
    } catch (error) {
      await recordCronState(key, {
        runId,
        path,
        status: "dispatch_error",
        error: error instanceof Error ? error.message : String(error),
        startedAt,
        finishedAt: new Date().toISOString(),
      });
      throw error;
    }
  };
}
