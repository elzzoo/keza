const mockGetAllActiveRoutes = jest.fn();
const mockGetAlertsByRoute = jest.fn();
const mockSendDigestEmail = jest.fn();
const mockFetchCalendarPrices = jest.fn();
const mockUpdateAlertAfterCheck = jest.fn();
const claims = new Map<string, string>();

jest.mock("@/lib/observedCron", () => ({ observeDailyCron: (_path: string, handler: unknown) => handler }));
jest.mock("@/lib/auth", () => ({ hasCronSecret: jest.fn(() => true) }));
jest.mock("@/lib/ratelimit", () => ({ rateLimitResponse: jest.fn(async () => null) }));
jest.mock("@/lib/alerts", () => ({
  getAllActiveRoutes: (...args: unknown[]) => mockGetAllActiveRoutes(...args),
  getAlertsByRoute: (...args: unknown[]) => mockGetAlertsByRoute(...args),
  sendDigestEmail: (...args: unknown[]) => mockSendDigestEmail(...args),
  updateAlertAfterCheck: (...args: unknown[]) => mockUpdateAlertAfterCheck(...args),
}));
jest.mock("@/lib/engine", () => ({
  fetchCalendarPrices: (...args: unknown[]) => mockFetchCalendarPrices(...args),
  CABIN_MULTIPLIER: { economy: 1 },
}));
jest.mock("@/lib/discord", () => ({ notifyCronSummary: jest.fn(async () => undefined) }));
jest.mock("@/lib/analytics", () => ({ trackServerEvent: jest.fn(async () => undefined) }));
jest.mock("@/lib/logger", () => ({ logError: jest.fn() }));
jest.mock("@/lib/redis", () => ({
  redis: { get: jest.fn(async () => null) },
  strictRedisGet: jest.fn(async (key: string) => claims.get(key) ?? null),
  strictRedisSet: jest.fn(async (key: string, value: string, options?: { nx?: boolean; xx?: boolean }) => {
    if (options?.nx && claims.has(key)) return null;
    if (options?.xx && !claims.has(key)) return null;
    claims.set(key, value);
    return "OK";
  }),
  strictRedisDeleteIfValue: jest.fn(async (key: string, expected: string) => {
    if (claims.get(key) !== expected) return false;
    claims.delete(key);
    return true;
  }),
  strictRedisSetIfValue: jest.fn(async (key: string, expected: string, value: string) => {
    if (claims.get(key) !== expected) return false;
    claims.set(key, value);
    return true;
  }),
}));
jest.mock("@sentry/nextjs", () => ({ withMonitor: (_name: string, callback: () => unknown) => callback() }));

import { NextRequest } from "next/server";
import { GET } from "@/app/api/cron/digest/route";
import { DefinitiveEmailRejectionError } from "@/lib/emailDeliveryError";

const originalToken = process.env.TRAVELPAYOUTS_TOKEN;
const originalResendKey = process.env.RESEND_API_KEY;

describe("digest cron delivery", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    claims.clear();
    jest.useFakeTimers().setSystemTime(new Date("2026-11-05T10:00:00Z"));
    process.env.TRAVELPAYOUTS_TOKEN = "test-token";
    process.env.RESEND_API_KEY = "re_test";
    mockGetAllActiveRoutes.mockResolvedValue(["DSS:CDG"]);
    mockGetAlertsByRoute.mockResolvedValue([{
      id: "digest-alert",
      email: "user@example.com",
      active: true,
      cabin: "economy",
      notifFrequency: "daily",
    }]);
    mockFetchCalendarPrices.mockResolvedValue([{ date: "2026-11-20", price: 400 }]);
    mockUpdateAlertAfterCheck.mockResolvedValue(undefined);
  });

  afterEach(() => jest.useRealTimers());
  afterAll(() => {
    if (originalToken === undefined) delete process.env.TRAVELPAYOUTS_TOKEN;
    else process.env.TRAVELPAYOUTS_TOKEN = originalToken;
    if (originalResendKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = originalResendKey;
  });

  it("reports a rejected email instead of completing silently", async () => {
    mockSendDigestEmail.mockResolvedValue(false);
    const response = await GET(new NextRequest("http://localhost/api/cron/digest"));
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.sent).toBe(0);
    expect(body.skipped).toBe(1);
    expect(body.errors).toEqual(["user@example.com: digest email was not accepted"]);
  });

  it("does not resend a successful recipient after another recipient fails", async () => {
    mockGetAlertsByRoute.mockResolvedValue([
      { id: "one", email: "one@example.com", active: true, cabin: "economy", notifFrequency: "daily" },
      { id: "two", email: "two@example.com", active: true, cabin: "economy", notifFrequency: "daily" },
    ]);
    mockSendDigestEmail.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const request = new NextRequest("http://localhost/api/cron/digest");

    expect((await (await GET(request)).json()).ok).toBe(false);
    const replay = await (await GET(request)).json();
    expect(replay.ok).toBe(false);
    expect(replay.alreadySent).toBe(1);
    expect(replay.errors).toContain("two@example.com: digest delivery requires reconciliation");
    expect(mockSendDigestEmail).toHaveBeenCalledTimes(2);
    expect(mockSendDigestEmail).toHaveBeenCalledWith(
      "one@example.com",
      expect.any(Array),
      [],
      expect.stringMatching(/^cron:email:digest:2026-11-05:[a-f0-9]{64}$/),
    );
  });

  it("reports failed post-delivery bookkeeping without resending on replay", async () => {
    mockSendDigestEmail.mockResolvedValue(true);
    mockUpdateAlertAfterCheck.mockRejectedValueOnce(new Error("Redis write failed"));
    const request = new NextRequest("http://localhost/api/cron/digest");

    const first = await (await GET(request)).json();
    expect(first.ok).toBe(false);
    expect(first.sent).toBe(1);
    expect(first.errors).toContain("user@example.com: 1 alert update(s) failed after delivery");
    expect(mockUpdateAlertAfterCheck).toHaveBeenCalledWith(
      "digest-alert", 400, true, { requireConfirmedWrite: true },
    );

    const replay = await (await GET(request)).json();
    expect(replay.alreadySent).toBe(1);
    expect(mockSendDigestEmail).toHaveBeenCalledTimes(1);
    expect(mockUpdateAlertAfterCheck).toHaveBeenCalledTimes(1);
  });

  it("retries after a definitive provider rejection only", async () => {
    mockSendDigestEmail.mockRejectedValueOnce(new DefinitiveEmailRejectionError("validation_error", 422))
      .mockResolvedValueOnce(true);
    const request = new NextRequest("http://localhost/api/cron/digest");

    const first = await (await GET(request)).json();
    expect(first.ok).toBe(false);
    expect(claims.size).toBe(0);

    const replay = await (await GET(request)).json();
    expect(replay.ok).toBe(true);
    expect(replay.sent).toBe(1);
    expect(mockSendDigestEmail).toHaveBeenCalledTimes(2);
  });

  it("does not retry after an uncertain transport error", async () => {
    mockSendDigestEmail.mockRejectedValueOnce(new Error("timeout"));
    const request = new NextRequest("http://localhost/api/cron/digest");

    expect((await (await GET(request)).json()).ok).toBe(false);
    expect(claims.size).toBe(1);
    const replay = await (await GET(request)).json();
    expect(replay.errors).toContain("user@example.com: digest delivery requires reconciliation");
    expect(mockSendDigestEmail).toHaveBeenCalledTimes(1);
  });

  it("does not send an incomplete digest when a calendar request fails", async () => {
    mockFetchCalendarPrices.mockRejectedValueOnce(new Error("supplier down"));
    const response = await GET(new NextRequest("http://localhost/api/cron/digest"));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.errors).toContain("DSS:CDG: calendar unavailable");
    expect(mockSendDigestEmail).not.toHaveBeenCalled();
    expect(claims.size).toBe(0);
  });

  it("still sends the other routes when one route cannot be priced", async () => {
    mockGetAllActiveRoutes.mockResolvedValue(["DSS:CDG", "CDG:JFK"]);
    mockGetAlertsByRoute.mockImplementation(async (from: string) => [{
      id: from, email: `${from}@example.com`, active: true, cabin: "economy", notifFrequency: "daily",
    }]);
    mockFetchCalendarPrices.mockImplementation(async (from: string) => {
      if (from === "DSS") throw new Error("supplier down");
      return [{ date: "2026-11-20", price: 400 }];
    });
    mockSendDigestEmail.mockResolvedValue(true);

    const response = await GET(new NextRequest("http://localhost/api/cron/digest"));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.sent).toBe(1);
    expect(mockSendDigestEmail).toHaveBeenCalledWith("CDG@example.com", expect.any(Array), [], expect.any(String));
  });

  it("does not price routes that only have instant alerts", async () => {
    mockGetAlertsByRoute.mockResolvedValue([{ id: "i", email: "i@example.com", active: true, cabin: "economy", notifFrequency: "instant" }]);
    await GET(new NextRequest("http://localhost/api/cron/digest"));
    expect(mockFetchCalendarPrices).not.toHaveBeenCalled();
  });

  it("does not send an incomplete digest when alerts cannot be read", async () => {
    mockGetAlertsByRoute.mockRejectedValueOnce(new Error("alerts down"));
    const response = await GET(new NextRequest("http://localhost/api/cron/digest"));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.errors).toContain("DSS:CDG: alerts unavailable");
    expect(mockSendDigestEmail).not.toHaveBeenCalled();
    expect(claims.size).toBe(0);
  });

  it("accepts a genuinely empty calendar without claiming an email", async () => {
    mockFetchCalendarPrices.mockResolvedValue([]);
    const response = await GET(new NextRequest("http://localhost/api/cron/digest"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.totalEmails).toBe(0);
    expect(claims.size).toBe(0);
  });

  it("fails when the calendar provider is not configured", async () => {
    delete process.env.TRAVELPAYOUTS_TOKEN;
    const response = await GET(new NextRequest("http://localhost/api/cron/digest"));
    expect(response.status).toBe(503);
    expect(mockGetAllActiveRoutes).not.toHaveBeenCalled();
  });

  it("does not claim a digest email without an email provider key", async () => {
    delete process.env.RESEND_API_KEY;
    const response = await GET(new NextRequest("http://localhost/api/cron/digest"));
    expect(response.status).toBe(503);
    expect(mockGetAllActiveRoutes).not.toHaveBeenCalled();
    expect(claims.size).toBe(0);
  });
});

it("still sends the complete digest on replay after a partial one", async () => {
  claims.clear();
  jest.clearAllMocks();
  jest.useFakeTimers().setSystemTime(new Date("2026-11-05T10:00:00Z"));
  process.env.TRAVELPAYOUTS_TOKEN = "test-token";
  process.env.RESEND_API_KEY = "re_test";
  mockGetAllActiveRoutes.mockResolvedValue(["DSS:CDG", "CDG:JFK"]);
  mockGetAlertsByRoute.mockImplementation(async (from: string) => [
    { id: from, email: "both@example.com", active: true, cabin: "economy", notifFrequency: "daily" },
  ]);
  let down = true;
  mockFetchCalendarPrices.mockImplementation(async (from: string) => {
    if (from === "DSS" && down) throw new Error("supplier down");
    return [{ date: "2026-11-20", price: 400 }];
  });
  mockSendDigestEmail.mockResolvedValue(true);
  mockUpdateAlertAfterCheck.mockResolvedValue(undefined);
  const request = new NextRequest("http://localhost/api/cron/digest");
  await GET(request);
  down = false;
  await GET(request);
  await GET(request);
  expect(mockSendDigestEmail.mock.calls.map((call) => (call[1] as unknown[]).length)).toEqual([1, 2]);
  jest.useRealTimers();
});
