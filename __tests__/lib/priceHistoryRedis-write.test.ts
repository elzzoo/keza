const mockHset = jest.fn();
const mockExpire = jest.fn();

jest.mock("@/lib/redis", () => ({
  strictRedisHset: (...args: unknown[]) => mockHset(...args),
  strictRedisExpire: (...args: unknown[]) => mockExpire(...args),
  redis: {
    hset: (...args: unknown[]) => mockHset(...args),
    expire: (...args: unknown[]) => mockExpire(...args),
  },
}));

import { recordDailyPrice } from "@/lib/priceHistoryRedis";

describe("recordDailyPrice", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHset.mockResolvedValue(1);
    mockExpire.mockResolvedValue(1);
  });

  it("confirms persistence only after the hash and expiry writes succeed", async () => {
    expect(await recordDailyPrice("dss", "cdg", 452.8)).toBe(true);
    expect(mockHset).toHaveBeenCalledWith(
      "keza:price:history:DSS:CDG",
      expect.objectContaining({ [new Date().toISOString().slice(0, 10)]: 453 }),
    );
    expect(mockExpire).toHaveBeenCalled();
  });

  it("reports a Redis failure without throwing to best-effort callers", async () => {
    mockHset.mockRejectedValue(new Error("down"));
    expect(await recordDailyPrice("DSS", "CDG", 450)).toBe(false);
    expect(mockExpire).not.toHaveBeenCalled();
  });

  it("does not confirm a history write if the TTL could not be applied", async () => {
    mockExpire.mockResolvedValue(0);
    expect(await recordDailyPrice("DSS", "CDG", 450)).toBe(false);
  });
});
