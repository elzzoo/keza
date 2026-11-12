const mockRedisGet = jest.fn();
const mockRedisSmembers = jest.fn();
const mockStrictRedisGet = jest.fn();
const mockStrictRedisSmembers = jest.fn();
const mockStrictRedisSet = jest.fn();
const mockLogError = jest.fn();

const mockGetActiveByEmail = jest.fn();
const mockGetById = jest.fn();
const mockGetActiveByRoute = jest.fn();
const mockGetAllRoutes = jest.fn();
const mockGetGroupedByEmail = jest.fn();
const mockSyncPriceAlertToPostgres = jest.fn();

jest.mock("@/lib/redis", () => ({
  strictRedisGet: (...args: unknown[]) => mockStrictRedisGet(...args),
  strictRedisSmembers: (...args: unknown[]) => mockStrictRedisSmembers(...args),
  strictRedisSet: (...args: unknown[]) => mockStrictRedisSet(...args),
  redis: {
    get: (...args: unknown[]) => mockRedisGet(...args),
    set: jest.fn(),
    smembers: (...args: unknown[]) => mockRedisSmembers(...args),
    sadd: jest.fn(),
    srem: jest.fn(),
    expire: jest.fn(),
  },
}));

jest.mock("@/lib/logger", () => ({
  logError: (...args: unknown[]) => mockLogError(...args),
}));

jest.mock("@/lib/alertsPostgres", () => ({
  getActivePriceAlertsByEmailFromPostgres: (...args: unknown[]) => mockGetActiveByEmail(...args),
  getPriceAlertByIdFromPostgres: (...args: unknown[]) => mockGetById(...args),
  getActivePriceAlertsByRouteFromPostgres: (...args: unknown[]) => mockGetActiveByRoute(...args),
  getAllActivePriceAlertRoutesFromPostgres: (...args: unknown[]) => mockGetAllRoutes(...args),
  getAllActivePriceAlertsByEmailFromPostgres: (...args: unknown[]) => mockGetGroupedByEmail(...args),
  syncPriceAlertToPostgres: (...args: unknown[]) => mockSyncPriceAlertToPostgres(...args),
}));

jest.mock("resend", () => ({
  Resend: jest.fn(() => ({ emails: { send: jest.fn() } })),
}));

jest.mock("@/lib/alertTokens", () => ({
  createManageAlertsToken: jest.fn(() => "manage-token"),
  createUnsubscribeAlertToken: jest.fn(() => "unsubscribe-token"),
}));

import {
  getAlertById,
  getAlertsByEmail,
  getAlertsByRoute,
  getAllActiveAlertsByEmail,
  getAllActiveRoutes,
  updateAlertAfterCheck,
  type PriceAlert,
} from "@/lib/alerts";

const OLD_ENV = process.env;

const alert: PriceAlert = {
  id: "alt_123",
  email: "user@example.com",
  from: "DSS",
  to: "CDG",
  cabin: "economy",
  basePrice: 800,
  targetPrice: 720,
  createdAt: "2026-09-16T10:00:00.000Z",
  notifCount: 0,
  active: true,
  notifFrequency: "instant",
};

describe("alerts Postgres-first reads", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV, PRICE_ALERTS_POSTGRES_SYNC: "1" };
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it("reads active alerts by email from Postgres when sync is enabled", async () => {
    mockGetActiveByEmail.mockResolvedValue([alert]);

    await expect(getAlertsByEmail("user@example.com")).resolves.toEqual([alert]);

    expect(mockGetActiveByEmail).toHaveBeenCalledWith("user@example.com");
    expect(mockRedisSmembers).not.toHaveBeenCalled();
  });

  it("falls back to Redis when a Postgres read fails", async () => {
    mockGetActiveByEmail.mockRejectedValue(new Error("db down"));
    mockRedisSmembers.mockResolvedValue(["alt_123"]);
    mockRedisGet.mockResolvedValue(alert);

    await expect(getAlertsByEmail("user@example.com")).resolves.toEqual([alert]);

    expect(mockRedisSmembers).toHaveBeenCalledWith("keza:alerts:email:user@example.com");
    expect(mockRedisGet).toHaveBeenCalledWith("keza:alert:alt_123");
    expect(mockLogError).toHaveBeenCalledWith(
      "[alerts] postgres read failed (getAlertsByEmail), falling back to Redis",
      expect.any(Error)
    );
  });

  it("keeps Redis reads when the sync flag is disabled", async () => {
    delete process.env.PRICE_ALERTS_POSTGRES_SYNC;
    mockRedisSmembers.mockResolvedValue(["alt_123"]);
    mockRedisGet.mockResolvedValue(alert);

    await expect(getAlertsByRoute("DSS", "CDG")).resolves.toEqual([alert]);

    expect(mockGetActiveByRoute).not.toHaveBeenCalled();
    expect(mockRedisSmembers).toHaveBeenCalledWith("keza:alerts:route:DSS:CDG");
  });

  it("routes id, route-list, and grouped reads through Postgres", async () => {
    const grouped = new Map([["user@example.com", [alert]]]);
    mockGetById.mockResolvedValue(alert);
    mockGetAllRoutes.mockResolvedValue(["DSS:CDG"]);
    mockGetGroupedByEmail.mockResolvedValue(grouped);

    await expect(getAlertById("alt_123")).resolves.toEqual(alert);
    await expect(getAllActiveRoutes()).resolves.toEqual(["DSS:CDG"]);
    await expect(getAllActiveAlertsByEmail()).resolves.toBe(grouped);

    expect(mockGetById).toHaveBeenCalledWith("alt_123");
    expect(mockGetAllRoutes).toHaveBeenCalledTimes(1);
    expect(mockGetGroupedByEmail).toHaveBeenCalledTimes(1);
  });

  it("fails closed when both Postgres and strict Redis route reads are unavailable", async () => {
    mockGetAllRoutes.mockRejectedValue(new Error("db down"));
    mockStrictRedisSmembers.mockRejectedValue(new Error("redis down"));

    await expect(getAllActiveRoutes({ strictRedisFallback: true })).rejects.toThrow("redis down");
    expect(mockStrictRedisSmembers).toHaveBeenCalledWith("keza:alerts:routes");
  });

  it("fails closed when strict Redis alert reads fail after a Postgres outage", async () => {
    mockGetActiveByRoute.mockRejectedValue(new Error("db down"));
    mockStrictRedisSmembers.mockResolvedValue(["alt_123"]);
    mockStrictRedisGet.mockRejectedValue(new Error("redis down"));

    await expect(getAlertsByRoute("DSS", "CDG", { strictRedisFallback: true })).rejects.toThrow("redis down");
    expect(mockStrictRedisSmembers).toHaveBeenCalledWith("keza:alerts:route:DSS:CDG");
    expect(mockStrictRedisGet).toHaveBeenCalledWith("keza:alert:alt_123");
  });

  it("reads active alerts through strict Redis after a Postgres outage", async () => {
    mockGetActiveByRoute.mockRejectedValue(new Error("db down"));
    mockStrictRedisSmembers.mockResolvedValue(["alt_123"]);
    mockStrictRedisGet.mockResolvedValue(alert);

    await expect(getAlertsByRoute("DSS", "CDG", { strictRedisFallback: true })).resolves.toEqual([alert]);
    expect(mockRedisSmembers).not.toHaveBeenCalled();
    expect(mockRedisGet).not.toHaveBeenCalled();
  });

  it("allows a genuinely empty strict Redis route list", async () => {
    mockGetAllRoutes.mockRejectedValue(new Error("db down"));
    mockStrictRedisSmembers.mockResolvedValue([]);

    await expect(getAllActiveRoutes({ strictRedisFallback: true })).resolves.toEqual([]);
  });

  it("reads a legacy JSON route index without mutating Redis during cron fallback", async () => {
    mockGetAllRoutes.mockRejectedValue(new Error("db down"));
    mockStrictRedisSmembers.mockRejectedValue(new Error("WRONGTYPE Operation against a key holding the wrong kind of value"));
    mockStrictRedisGet.mockResolvedValue(["DSS:CDG"]);

    await expect(getAllActiveRoutes({ strictRedisFallback: true })).resolves.toEqual(["DSS:CDG"]);
    expect(mockStrictRedisGet).toHaveBeenCalledWith("keza:alerts:routes");
  });

  it("reads a legacy JSON alert index through strict Redis fallback", async () => {
    mockGetActiveByRoute.mockRejectedValue(new Error("db down"));
    mockStrictRedisSmembers.mockRejectedValue(new Error("WRONGTYPE Operation against a key holding the wrong kind of value"));
    mockStrictRedisGet.mockImplementation(async (key: string) => key === "keza:alerts:route:DSS:CDG" ? ["alt_123"] : alert);

    await expect(getAlertsByRoute("DSS", "CDG", { strictRedisFallback: true })).resolves.toEqual([alert]);
    expect(mockStrictRedisGet).toHaveBeenCalledWith("keza:alerts:route:DSS:CDG");
    expect(mockStrictRedisGet).toHaveBeenCalledWith("keza:alert:alt_123");
  });

  it("does not mistake a strict Redis outage for a legacy index", async () => {
    mockGetAllRoutes.mockRejectedValue(new Error("db down"));
    mockStrictRedisSmembers.mockRejectedValue(new Error("redis down"));

    await expect(getAllActiveRoutes({ strictRedisFallback: true })).rejects.toThrow("redis down");
    expect(mockStrictRedisGet).not.toHaveBeenCalled();
  });

  it("rejects an invalid legacy index instead of treating it as empty", async () => {
    mockGetAllRoutes.mockRejectedValue(new Error("db down"));
    mockStrictRedisSmembers.mockRejectedValue(new Error("WRONGTYPE"));
    mockStrictRedisGet.mockResolvedValue({ unexpected: true });

    await expect(getAllActiveRoutes({ strictRedisFallback: true })).rejects.toThrow("Invalid legacy alert index");
  });

  it("requires a confirmed post-delivery alert write", async () => {
    delete process.env.PRICE_ALERTS_POSTGRES_SYNC;
    mockStrictRedisGet.mockResolvedValue({ ...alert });
    mockStrictRedisSet.mockResolvedValue(null);

    await expect(updateAlertAfterCheck("alt_123", 400, true, { requireConfirmedWrite: true }))
      .rejects.toThrow("Alert update not confirmed");
    expect(mockStrictRedisSet).toHaveBeenCalledWith(
      "keza:alert:alt_123",
      expect.objectContaining({ lastPrice: 400, notifCount: 1 }),
      { ex: 90 * 86400 },
    );
  });

  it("rejects a missing alert rather than silently skipping post-delivery bookkeeping", async () => {
    delete process.env.PRICE_ALERTS_POSTGRES_SYNC;
    mockStrictRedisGet.mockResolvedValue(null);

    await expect(updateAlertAfterCheck("alt_123", 400, true, { requireConfirmedWrite: true }))
      .rejects.toThrow("Alert unavailable after delivery");
    expect(mockStrictRedisSet).not.toHaveBeenCalled();
  });

  it("reports Postgres sync failure after a confirmed Redis write", async () => {
    mockStrictRedisGet.mockResolvedValue({ ...alert });
    mockStrictRedisSet.mockResolvedValue("OK");
    mockSyncPriceAlertToPostgres.mockRejectedValue(new Error("db down"));

    await expect(updateAlertAfterCheck("alt_123", 400, true, { requireConfirmedWrite: true }))
      .rejects.toThrow("db down");
    expect(mockStrictRedisSet).toHaveBeenCalledTimes(1);
    expect(mockSyncPriceAlertToPostgres).toHaveBeenCalledWith(expect.objectContaining({ lastPrice: 400 }));
  });
});
