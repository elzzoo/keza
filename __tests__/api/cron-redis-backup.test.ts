import { GET } from "@/app/api/cron/redis-backup/route";
import { NextRequest, NextResponse } from "next/server";

const mockHasCronSecret = jest.fn();
const mockRateLimitResponse = jest.fn();
const mockBuildCriticalRedisBackup = jest.fn();
const mockRedisSet = jest.fn();
const mockRedisGet = jest.fn();
const mockRedisCompareDel = jest.fn();
const mockRedisCompareSet = jest.fn();
const mockResendSend = jest.fn();
const mockLogWarn = jest.fn();
const mockLogError = jest.fn();
const mockCaptureMessage = jest.fn();

jest.mock("@/lib/auth", () => ({
  hasCronSecret: (...args: unknown[]) => mockHasCronSecret(...args),
}));

jest.mock("@/lib/ratelimit", () => ({
  rateLimitResponse: (...args: unknown[]) => mockRateLimitResponse(...args),
}));

jest.mock("@/lib/redisBackup", () => ({
  REDIS_BACKUP_LAST_KEY: "keza:backup:redis:last",
  REDIS_BACKUP_COUNTS_KEY: "keza:backup:redis:last_counts",
  REDIS_BACKUP_META_KEY: "keza:backup:redis:last_meta",
  REDIS_BACKUP_STATE_TTL_SECONDS: 30 * 24 * 60 * 60,
  buildCriticalRedisBackup: (...args: unknown[]) => mockBuildCriticalRedisBackup(...args),
}));

jest.mock("@/lib/redis", () => ({
  strictRedisSet: (...args: unknown[]) => mockRedisSet(...args),
  strictRedisGet: (...args: unknown[]) => mockRedisGet(...args),
  strictRedisDeleteIfValue: (...args: unknown[]) => mockRedisCompareDel(...args),
  strictRedisSetIfValue: (...args: unknown[]) => mockRedisCompareSet(...args),
  redis: {
    set: (...args: unknown[]) => mockRedisSet(...args),
    get: (...args: unknown[]) => mockRedisGet(...args),
  },
}));

jest.mock("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: { send: (...args: unknown[]) => mockResendSend(...args) },
  })),
}));

jest.mock("@/lib/logger", () => ({
  logWarn: (...args: unknown[]) => mockLogWarn(...args),
  logError: (...args: unknown[]) => mockLogError(...args),
}));

jest.mock("@sentry/nextjs", () => ({
  withMonitor: (_name: string, callback: () => unknown) => callback(),
  captureMessage: (...args: unknown[]) => mockCaptureMessage(...args),
}));

const OLD_ENV = process.env;

const backup = {
  exportedAt: "2026-09-16T09:00:00.000Z",
  formatVersion: 2,
  redis: {
    keyPrefix: "prod",
    nodeEnv: "production",
    vercelEnv: "production",
  },
  sources: {
    priceAlerts: { routes: [], routeIndexes: [], alerts: [], missingAlertIds: [] },
    b2bLeads: [],
    pushSubscriptions: { global: [], perEmail: [] },
    proWaitlist: [],
    newsletterSubscribers: [],
    milesAlerts: [],
  },
  counts: {
    priceAlerts: 2,
    missingPriceAlerts: 0,
    b2bLeads: 1,
    pushGlobalSubscriptions: 0,
    pushEmailBuckets: 0,
    proWaitlist: 3,
    newsletterSubscribers: 4,
    milesAlerts: 5,
  },
};

describe("GET /api/cron/redis-backup", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV, CRON_SECRET: "cron-secret", RESEND_API_KEY: "resend-key" };
    delete process.env.ADMIN_BACKUP_EMAIL;
    mockHasCronSecret.mockReturnValue(true);
    mockRateLimitResponse.mockResolvedValue(null);
    mockBuildCriticalRedisBackup.mockResolvedValue(backup);
    mockRedisSet.mockResolvedValue("OK");
    mockRedisGet.mockResolvedValue(null);
    mockRedisCompareDel.mockResolvedValue(true);
    mockRedisCompareSet.mockResolvedValue(true);
    mockResendSend.mockResolvedValue({ data: { id: "email_1" } });
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it("rejects unauthorized requests", async () => {
    mockHasCronSecret.mockReturnValue(false);

    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));
    const data = await res.json();

    expect(res.status).toBe(401);
    expect(data.ok).toBe(false);
    expect(mockBuildCriticalRedisBackup).not.toHaveBeenCalled();
  });

  it("does not build or claim a backup without an email provider key", async () => {
    delete process.env.RESEND_API_KEY;
    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));
    expect(res.status).toBe(503);
    expect(mockBuildCriticalRedisBackup).not.toHaveBeenCalled();
    expect(mockRedisSet).not.toHaveBeenCalledWith(
      expect.stringContaining("cron:email:redis-backup:"),
      expect.stringMatching(/^pending:/),
      expect.anything(),
    );
  });

  it("returns rate limit responses before auth and backup work", async () => {
    mockRateLimitResponse.mockResolvedValue(
      NextResponse.json({ error: "Too many requests" }, { status: 429 }),
    );

    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));

    expect(res.status).toBe(429);
    expect(mockHasCronSecret).toHaveBeenCalledTimes(1);
    expect(mockBuildCriticalRedisBackup).not.toHaveBeenCalled();
  });

  it("records backup counts and warns when no backup email is configured", async () => {
    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));
    const data = await res.json();

    expect(res.status).toBe(503);
    expect(data.ok).toBe(false);
    expect(data.emailed).toBe(false);
    expect(data.counts).toEqual(backup.counts);
    expect(mockRedisSet).not.toHaveBeenCalledWith(
      "keza:backup:redis:last",
      backup.exportedAt,
      expect.anything(),
    );
    expect(mockRedisSet).not.toHaveBeenCalledWith(
      "keza:backup:redis:last_counts",
      backup.counts,
      expect.anything(),
    );
    expect(mockRedisSet).toHaveBeenCalledWith(
      "keza:backup:redis:last_meta",
      {
        exportedAt: backup.exportedAt,
        emailed: false,
        warning: "ADMIN_BACKUP_EMAIL not configured",
      },
      expect.objectContaining({ ex: expect.any(Number) }),
    );
    expect(mockLogWarn).toHaveBeenCalledWith(
      "[api/cron/redis-backup] ADMIN_BACKUP_EMAIL is not configured",
      undefined,
      { counts: backup.counts },
    );
    expect(mockResendSend).not.toHaveBeenCalled();
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:redis-backup"),
      expect.objectContaining({ status: "rejected" }),
      expect.anything(),
    );
  });

  it("emails the JSON backup when ADMIN_BACKUP_EMAIL is configured", async () => {
    process.env.ADMIN_BACKUP_EMAIL = "ops@example.com";

    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.emailed).toBe(true);
    expect(mockResendSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "ops@example.com",
        subject: "Xalifly Redis backup — 2026-09-16",
        text: expect.stringContaining("Redis key prefix: prod"),
        attachments: [
          expect.objectContaining({
            filename: "xalifly-redis-backup-2026-09-16.json",
            content: expect.any(String),
          }),
        ],
      }),
      { idempotencyKey: expect.stringMatching(/^cron:email:redis-backup:2026-09-16:[a-f0-9]{64}$/) },
    );
    expect(mockRedisSet).toHaveBeenCalledWith(
      "keza:backup:redis:last_meta",
      {
        exportedAt: backup.exportedAt,
        emailed: true,
        emailTo: "ops@example.com",
      },
      expect.objectContaining({ ex: expect.any(Number) }),
    );
    expect(mockCaptureMessage).toHaveBeenCalledWith(
      "[cron] Redis backup emailed",
      expect.objectContaining({ level: "info" }),
    );
  });

  it("labels an emailed snapshot as partial when an indexed alert is missing", async () => {
    process.env.ADMIN_BACKUP_EMAIL = "ops@example.com";
    mockBuildCriticalRedisBackup.mockResolvedValue({
      ...backup,
      sources: {
        ...backup.sources,
        priceAlerts: { ...backup.sources.priceAlerts, missingAlertIds: ["expired"] },
      },
      counts: { ...backup.counts, missingPriceAlerts: 1 },
    });

    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toEqual(expect.objectContaining({ ok: true, partial: true, warning: expect.stringContaining("1 alerte(s) indexée(s)") }));
    expect(mockResendSend).toHaveBeenCalledWith(
      expect.objectContaining({ text: expect.stringContaining("WARNING: 1 indexed price alert") }),
      expect.anything(),
    );
    expect(mockRedisSet).toHaveBeenCalledWith(
      "keza:backup:redis:last_meta",
      expect.objectContaining({ emailed: true, warning: expect.stringContaining("Sauvegarde partielle") }),
      expect.anything(),
    );
    expect(mockCaptureMessage).toHaveBeenCalledWith(
      "[cron] Partial Redis backup emailed",
      expect.objectContaining({ level: "warning" }),
    );
  });

  it("does not record an emailed backup when Resend rejects it", async () => {
    process.env.ADMIN_BACKUP_EMAIL = "ops@example.com";
    mockResendSend.mockResolvedValue({ data: null, error: { name: "validation_error" } });

    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));
    expect(res.status).toBe(500);
    expect(mockRedisSet).not.toHaveBeenCalledWith(
      "keza:backup:redis:last_meta",
      expect.objectContaining({ emailed: true }),
      expect.anything(),
    );
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:redis-backup"),
      expect.objectContaining({ status: "rejected" }),
      expect.anything(),
    );
    expect(mockRedisCompareDel).not.toHaveBeenCalled();
  });

  it("clears a backup claim only after a definitive provider rejection", async () => {
    process.env.ADMIN_BACKUP_EMAIL = "ops@example.com";
    mockResendSend.mockResolvedValue({ data: null, error: { name: "validation_error", statusCode: 422 } });

    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));
    expect(res.status).toBe(500);
    expect(mockRedisCompareDel).toHaveBeenCalledWith(
      expect.stringMatching(/^cron:email:redis-backup:2026-09-16:[a-f0-9]{64}$/),
      expect.stringMatching(/^pending:/),
    );
  });

  it("does not confirm a backup without a provider delivery ID", async () => {
    process.env.ADMIN_BACKUP_EMAIL = "ops@example.com";
    mockResendSend.mockResolvedValue({ data: null, error: null });

    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));
    expect(res.status).toBe(500);
    expect(mockRedisCompareSet).not.toHaveBeenCalledWith(
      expect.stringMatching(/^cron:email:redis-backup:/),
      expect.anything(),
      "1",
      expect.anything(),
    );
    expect(mockRedisCompareDel).not.toHaveBeenCalled();
  });

  it("retains the backup claim on a contradictory provider response", async () => {
    process.env.ADMIN_BACKUP_EMAIL = "ops@example.com";
    mockResendSend.mockResolvedValue({
      data: { id: "email_accepted" },
      error: { name: "validation_error", statusCode: 422 },
    });

    const res = await GET(new NextRequest("http://localhost/api/cron/redis-backup"));
    expect(res.status).toBe(500);
    expect(mockRedisCompareDel).not.toHaveBeenCalled();
  });

  it.each([
    "keza:backup:redis:last",
    "keza:backup:redis:last_counts",
    "keza:backup:redis:last_meta",
  ])("leaves an accepted backup unresolved if %s persistence fails", async (failedKey) => {
    process.env.ADMIN_BACKUP_EMAIL = "ops@example.com";
    let claim: string | null = null;
    mockRedisSet.mockImplementation(async (key: string, value: string, options?: { nx?: boolean; xx?: boolean }) => {
      if (key.startsWith("cron:email:redis-backup:")) {
        if (options?.nx && claim !== null) return null;
        if (options?.xx && claim === null) return null;
        claim = value;
        return "OK";
      }
      if (key === failedKey) throw new Error("backup state unavailable");
      return "OK";
    });
    mockRedisGet.mockImplementation(async (key: string) =>
      key.startsWith("cron:email:redis-backup:") ? claim : null);
    mockRedisCompareSet.mockImplementation(async (_key: string, expected: string, value: string) => {
      if (claim !== expected) return false;
      claim = value;
      return true;
    });
    const request = new NextRequest("http://localhost/api/cron/redis-backup");

    expect((await GET(request)).status).toBe(500);
    expect(claim).toMatch(/^pending:/);
    const replay = await GET(request);
    expect(replay.status).toBe(503);
    expect(await replay.json()).toEqual(expect.objectContaining({ ok: false, emailed: false }));
    expect(mockResendSend).toHaveBeenCalledTimes(1);
    expect(mockRedisCompareSet).not.toHaveBeenCalled();
  });
});
