const mockHasCronSecret = jest.fn();
const mockRateLimitResponse = jest.fn();
const mockFetchCalendarPrices = jest.fn();
const mockRecordDailyPrice = jest.fn();
const mockRedisSet = jest.fn();
const mockRedisGet = jest.fn();

jest.mock("@/lib/auth", () => ({ hasCronSecret: (...args: unknown[]) => mockHasCronSecret(...args) }));
jest.mock("@/lib/ratelimit", () => ({ rateLimitResponse: (...args: unknown[]) => mockRateLimitResponse(...args) }));
jest.mock("@/lib/engine", () => ({ fetchCalendarPrices: (...args: unknown[]) => mockFetchCalendarPrices(...args) }));
jest.mock("@/lib/priceHistoryRedis", () => ({ recordDailyPrice: (...args: unknown[]) => mockRecordDailyPrice(...args) }));
jest.mock("@/lib/redis", () => ({
  strictRedisSet: (...args: unknown[]) => mockRedisSet(...args),
  strictRedisGet: (...args: unknown[]) => mockRedisGet(...args),
  redis: {
  set: (...args: unknown[]) => mockRedisSet(...args),
  get: (...args: unknown[]) => mockRedisGet(...args),
} }));
jest.mock("@/lib/logger", () => ({ logError: jest.fn(), logWarn: jest.fn() }));
jest.mock("@sentry/nextjs", () => ({ withMonitor: (_name: string, callback: () => unknown) => callback() }));

import { NextRequest } from "next/server";
import { GET } from "@/app/api/cron/price-snapshot/route";

describe("price snapshot cron completion", () => {
  const request = new NextRequest("http://localhost/api/cron/price-snapshot");

  beforeEach(() => {
    jest.clearAllMocks();
    mockHasCronSecret.mockReturnValue(true);
    mockRateLimitResponse.mockResolvedValue(null);
    mockRedisSet.mockResolvedValue("OK");
    mockRedisGet.mockResolvedValue(null);
    mockFetchCalendarPrices.mockResolvedValue([]);
    mockFetchCalendarPrices.mockResolvedValueOnce([{ date: "2026-11-20", price: 500 }]);
  });

  it("waits for persistence before reporting a completed job", async () => {
    let finish!: (persisted: boolean) => void;
    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    mockRecordDailyPrice.mockImplementation(() => new Promise<boolean>((resolve) => {
      finish = resolve;
      markStarted();
    }));

    let resolved = false;
    const pending = GET(request).then((response) => { resolved = true; return response; });
    await started;
    expect(resolved).toBe(false);
    expect(mockRedisSet).not.toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:price-snapshot"),
      expect.objectContaining({ status: "completed" }),
      expect.anything(),
    );

    finish(true);
    const response = await pending;
    expect(response.status).toBe(200);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:price-snapshot"),
      expect.objectContaining({ status: "completed" }),
      expect.anything(),
    );
  });

  it("marks a rejected persistence attempt as failed", async () => {
    mockRecordDailyPrice.mockResolvedValue(false);
    const response = await GET(request);
    expect(response.status).toBe(503);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:price-snapshot"),
      expect.objectContaining({ status: "rejected" }),
      expect.anything(),
    );
  });

  it("does not report success when no route has a usable price", async () => {
    mockFetchCalendarPrices.mockReset().mockResolvedValue([]);
    const response = await GET(request);
    expect(response.status).toBe(503);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:price-snapshot"),
      expect.objectContaining({ status: "rejected" }),
      expect.anything(),
    );
  });

  it("rejects a partial day when one corridor's calendar provider fails", async () => {
    mockFetchCalendarPrices.mockReset().mockResolvedValue([]);
    mockFetchCalendarPrices.mockResolvedValueOnce([{ date: "2026-11-20", price: 500 }]);
    mockFetchCalendarPrices.mockResolvedValueOnce([]);
    mockFetchCalendarPrices.mockRejectedValueOnce(new Error("provider timeout"));
    mockRecordDailyPrice.mockResolvedValue(true);

    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toMatchObject({ ok: false, recorded: 1 });
    expect(body.errors).toContain("ABJ-CDG: calendar unavailable");
    expect(mockFetchCalendarPrices).toHaveBeenCalledWith(
      "ABJ", "CDG", expect.any(String), { requireProviderSuccess: true },
    );
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:price-snapshot"),
      expect.objectContaining({ status: "rejected" }),
      expect.anything(),
    );
  });
});
