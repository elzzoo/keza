const mockClientGet = jest.fn();
const mockClientSet = jest.fn();
const mockClientHset = jest.fn();
const mockClientExpire = jest.fn();

jest.mock("@upstash/redis", () => ({
  Redis: jest.fn().mockImplementation(() => ({
    get: (...args: unknown[]) => mockClientGet(...args),
    set: (...args: unknown[]) => mockClientSet(...args),
    hset: (...args: unknown[]) => mockClientHset(...args),
    expire: (...args: unknown[]) => mockClientExpire(...args),
  })),
}));
jest.mock("@sentry/nextjs", () => ({ captureException: jest.fn() }));

import { strictRedisExpire, strictRedisGet, strictRedisHset, strictRedisSet } from "@/lib/redis";

const originalEnv = process.env;

describe("strict Redis operations for cron safety", () => {
  beforeAll(() => {
    process.env = {
      ...originalEnv,
      UPSTASH_REDIS_REST_URL: "https://fake-redis.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "fake-token",
      NEXT_REDIS_PREFIX: "test",
    };
  });

  afterAll(() => { process.env = originalEnv; });

  beforeEach(() => {
    jest.clearAllMocks();
    mockClientGet.mockResolvedValue(null);
    mockClientSet.mockResolvedValue("OK");
    mockClientHset.mockResolvedValue(1);
    mockClientExpire.mockResolvedValue(1);
  });

  it("distinguishes a missing key from an unavailable Redis read", async () => {
    await expect(strictRedisGet("cron:daily:lastRun")).resolves.toBeNull();
    expect(mockClientGet).toHaveBeenCalledWith("test:cron:daily:lastRun");

    mockClientGet.mockRejectedValue(new Error("redis unavailable"));
    await expect(strictRedisGet("cron:daily:lastRun")).rejects.toThrow("redis unavailable");
  });

  it("distinguishes an NX conflict from an unavailable Redis write", async () => {
    mockClientSet.mockResolvedValueOnce(null);
    await expect(strictRedisSet("cron:lock", "1", { nx: true, ex: 600 })).resolves.toBeNull();
    expect(mockClientSet).toHaveBeenCalledWith("test:cron:lock", "1", { nx: true, ex: 600 });

    mockClientSet.mockRejectedValue(new Error("redis unavailable"));
    await expect(strictRedisSet("cron:lock", "1", { nx: true, ex: 600 })).rejects.toThrow("redis unavailable");
  });

  it("propagates history hash and expiry failures", async () => {
    await expect(strictRedisHset("history", { "2026-11-05": 400 })).resolves.toBe(1);
    expect(mockClientHset).toHaveBeenCalledWith("test:history", { "2026-11-05": 400 });
    mockClientExpire.mockRejectedValue(new Error("redis unavailable"));
    await expect(strictRedisExpire("history", 60)).rejects.toThrow("redis unavailable");
  });
});
