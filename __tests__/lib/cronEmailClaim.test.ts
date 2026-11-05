const mockStrictRedisGet = jest.fn();
const mockStrictRedisSet = jest.fn();

jest.mock("@/lib/redis", () => ({
  strictRedisGet: (...args: unknown[]) => mockStrictRedisGet(...args),
  strictRedisSet: (...args: unknown[]) => mockStrictRedisSet(...args),
}));

import { claimCronEmail, confirmCronEmail } from "@/lib/cronEmailClaim";

describe("cron email delivery claims", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStrictRedisSet.mockResolvedValue("OK");
    mockStrictRedisGet.mockResolvedValue(null);
  });

  it("claims before sending and confirms only an existing claim", async () => {
    expect(await claimCronEmail("delivery:1")).toBe("claimed");
    expect(mockStrictRedisSet).toHaveBeenCalledWith("delivery:1", "pending", { nx: true, ex: 31 * 86400 });
    await confirmCronEmail("delivery:1");
    expect(mockStrictRedisSet).toHaveBeenCalledWith("delivery:1", "1", { xx: true, ex: 31 * 86400 });
  });

  it("skips a legacy or confirmed send without making a new claim", async () => {
    mockStrictRedisSet.mockResolvedValue(null);
    mockStrictRedisGet.mockResolvedValue("1");
    expect(await claimCronEmail("delivery:1")).toBe("sent");
  });

  it("does not replay an unresolved claim", async () => {
    mockStrictRedisSet.mockResolvedValue(null);
    mockStrictRedisGet.mockResolvedValue("pending");
    expect(await claimCronEmail("delivery:1")).toBe("unresolved");
  });

  it("fails closed on Redis errors or a missing claim at confirmation", async () => {
    mockStrictRedisSet.mockRejectedValueOnce(new Error("redis unavailable"));
    await expect(claimCronEmail("delivery:1")).rejects.toThrow("redis unavailable");
    mockStrictRedisSet.mockResolvedValueOnce(null);
    await expect(confirmCronEmail("delivery:1")).rejects.toThrow("could not be confirmed");
  });
});
