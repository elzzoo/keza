const mockRedisGet = jest.fn();
const mockRedisSet = jest.fn();

jest.mock("@/lib/redis", () => ({
  strictRedisGet: (...args: unknown[]) => mockRedisGet(...args),
  strictRedisSet: (...args: unknown[]) => mockRedisSet(...args),
  redis: { set: (...args: unknown[]) => mockRedisSet(...args) },
}));
jest.mock("@/lib/ratelimit", () => ({ rateLimitResponse: jest.fn(async () => null) }));
jest.mock("@/lib/auth", () => ({ hasCronSecret: jest.fn(() => true) }));
jest.mock("@sentry/nextjs", () => ({ withMonitor: (_name: string, fn: () => unknown) => fn() }));
jest.mock("@/lib/logger", () => ({ logError: jest.fn(), logWarn: jest.fn() }));

import { PROMOS_KEY } from "@/lib/promotions/engine";
import { GET } from "@/app/api/cron/promotions/route";

describe("promotions cron cache write", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRedisGet.mockResolvedValue(null);
    mockRedisSet.mockResolvedValue("OK");
  });

  it("completes after a confirmed required cache write", async () => {
    const response = await GET(new Request("http://localhost/api/cron/promotions"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true });
    expect(mockRedisSet).toHaveBeenCalledWith(PROMOS_KEY, expect.any(Array), expect.anything());
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:promotions"),
      expect.objectContaining({ status: "completed" }),
      expect.anything(),
    );
  });

  it("rejects when Redis does not confirm the cache write", async () => {
    mockRedisSet.mockImplementation(async (key: string) => key === PROMOS_KEY ? null : "OK");
    const response = await GET(new Request("http://localhost/api/cron/promotions"));
    expect(response.status).toBe(500);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:promotions"),
      expect.objectContaining({ status: "rejected" }),
      expect.anything(),
    );
  });
});
