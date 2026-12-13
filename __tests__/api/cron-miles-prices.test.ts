const mockRedisGet = jest.fn();
const mockRedisSet = jest.fn();
const mockRecalibrate = jest.fn();
const mockGetForexRate = jest.fn();

jest.mock("@/lib/observedCron", () => ({ observeDailyCron: (_path: string, handler: unknown) => handler }));
jest.mock("@/lib/redis", () => ({ redis: {
  get: (...args: unknown[]) => mockRedisGet(...args),
  set: (...args: unknown[]) => mockRedisSet(...args),
},
  strictRedisGet: (...args: unknown[]) => mockRedisGet(...args),
  strictRedisSet: (...args: unknown[]) => mockRedisSet(...args),
}));
jest.mock("@/data/milesPrices", () => ({ MILES_PRICE_MAP: new Map([["flying-blue", 1.2]]) }));
jest.mock("@/lib/autoCalibrate", () => ({
  recalibrate: (...args: unknown[]) => mockRecalibrate(...args),
  getForexRate: (...args: unknown[]) => mockGetForexRate(...args),
}));
jest.mock("@/lib/auth", () => ({ hasCronSecret: jest.fn(() => true) }));
jest.mock("@/lib/ratelimit", () => ({ rateLimitResponse: jest.fn(async () => null) }));
jest.mock("@/lib/logger", () => ({ logError: jest.fn() }));
jest.mock("@sentry/nextjs", () => ({ withMonitor: (_name: string, callback: () => unknown) => callback() }));

import { GET } from "@/app/api/cron/miles-prices/route";

describe("miles price cron Redis consistency", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRecalibrate.mockResolvedValue({});
    mockGetForexRate.mockResolvedValue(600);
    mockRedisGet.mockResolvedValue(1.4);
    mockRedisSet.mockResolvedValue("OK");
  });

  it("does not overwrite a calibrated value when Redis read fails", async () => {
    mockRedisGet.mockRejectedValue(new Error("redis unavailable"));

    const response = await GET(new Request("http://localhost/api/cron/miles-prices"));
    expect(response.status).toBe(500);
    expect((await response.json()).ok).toBe(false);
    expect(mockRedisSet).not.toHaveBeenCalledWith("miles:price:flying-blue", expect.anything(), expect.anything());
  });

  it("does not report success when the freshness stamp fails", async () => {
    mockRedisSet.mockImplementation(async (key: string) => {
      if (key === "miles:lastUpdated:flying-blue") throw new Error("redis unavailable");
      return "OK";
    });

    const response = await GET(new Request("http://localhost/api/cron/miles-prices"));
    expect(response.status).toBe(500);
    expect((await response.json()).ok).toBe(false);
  });
});
