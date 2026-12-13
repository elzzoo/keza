const mockRedisEval = jest.fn();
const mockRedisGet = jest.fn();
const mockRedisDel = jest.fn();

jest.mock("@upstash/redis", () => ({
  Redis: jest.fn().mockImplementation(() => ({
    eval: mockRedisEval,
    get: mockRedisGet,
    del: mockRedisDel,
  })),
}));

import { strictRedisDeleteIfValue, strictRedisSetIfValue } from "@/lib/redis";

const originalEnv = process.env;

beforeAll(() => {
  process.env = {
    ...originalEnv,
    UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "test_token",
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.NEXT_REDIS_PREFIX;
  delete process.env.REDIS_KEY_PREFIX;
});

afterAll(() => { process.env = originalEnv; });

describe("strictRedisDeleteIfValue", () => {
  it("atomically deletes only an exact match and prefixes the key", async () => {
    process.env.NEXT_REDIS_PREFIX = "preview";
    mockRedisEval.mockResolvedValueOnce(1);

    await expect(strictRedisDeleteIfValue("claim:123", "pending:token")).resolves.toBe(true);

    expect(mockRedisEval).toHaveBeenCalledWith(
      expect.stringMatching(/redis\.call\('GET', KEYS\[1\]\) == ARGV\[1\][\s\S]*redis\.call\('DEL', KEYS\[1\]\)/),
      ["preview:claim:123"],
      ["pending:token"],
    );
    expect(mockRedisGet).not.toHaveBeenCalled();
    expect(mockRedisDel).not.toHaveBeenCalled();
  });

  it("returns false for a mismatch without issuing a separate delete", async () => {
    mockRedisEval.mockResolvedValueOnce(0);

    await expect(strictRedisDeleteIfValue("claim:123", "other-token")).resolves.toBe(false);

    expect(mockRedisEval).toHaveBeenCalledWith(expect.any(String), ["claim:123"], ["other-token"]);
    expect(mockRedisDel).not.toHaveBeenCalled();
  });

  it("does not double-prefix an already-prefixed key", async () => {
    process.env.NEXT_REDIS_PREFIX = "preview";
    mockRedisEval.mockResolvedValueOnce(0);

    await strictRedisDeleteIfValue("preview:claim:123", "pending:token");

    expect(mockRedisEval).toHaveBeenCalledWith(expect.any(String), ["preview:claim:123"], ["pending:token"]);
  });

  it("throws when Redis EVAL fails", async () => {
    const failure = new Error("Redis unavailable");
    mockRedisEval.mockRejectedValueOnce(failure);

    await expect(strictRedisDeleteIfValue("claim:123", "pending:token")).rejects.toBe(failure);
  });
});

describe("strictRedisSetIfValue", () => {
  it("atomically confirms only the matching owner token with a TTL", async () => {
    process.env.NEXT_REDIS_PREFIX = "preview";
    mockRedisEval.mockResolvedValueOnce("OK");

    await expect(strictRedisSetIfValue("claim:123", "pending:owner", "1", 31 * 86400))
      .resolves.toBe(true);
    expect(mockRedisEval).toHaveBeenCalledWith(
      expect.stringMatching(/redis\.call\('GET', KEYS\[1\]\) == ARGV\[1\][\s\S]*redis\.call\('SET', KEYS\[1\], ARGV\[2\], 'EX', ARGV\[3\]\)/),
      ["preview:claim:123"],
      ["pending:owner", "1", 31 * 86400],
    );
  });

  it("can atomically update a matching value without adding an expiry", async () => {
    mockRedisEval.mockResolvedValueOnce("OK");
    await expect(strictRedisSetIfValue("pro:user", "sub_123", "cancelled")).resolves.toBe(true);
    expect(mockRedisEval).toHaveBeenCalledWith(
      expect.stringMatching(/redis\.call\('GET', KEYS\[1\]\) == ARGV\[1\][\s\S]*redis\.call\('SET', KEYS\[1\], ARGV\[2\]\)/),
      expect.arrayContaining([expect.stringContaining("pro:user")]),
      ["sub_123", "cancelled"],
    );
  });

  it("does not confirm a successor claim owned by another attempt", async () => {
    mockRedisEval.mockResolvedValueOnce(null);
    await expect(strictRedisSetIfValue("claim:123", "pending:stale", "1", 300))
      .resolves.toBe(false);
  });
});
