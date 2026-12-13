const mockStrictRedisGet = jest.fn();
const mockStrictRedisSet = jest.fn();
const mockStrictRedisDeleteIfValue = jest.fn();
const mockStrictRedisSetIfValue = jest.fn();

jest.mock("@/lib/redis", () => ({
  strictRedisGet: (...args: unknown[]) => mockStrictRedisGet(...args),
  strictRedisSet: (...args: unknown[]) => mockStrictRedisSet(...args),
  strictRedisDeleteIfValue: (...args: unknown[]) => mockStrictRedisDeleteIfValue(...args),
  strictRedisSetIfValue: (...args: unknown[]) => mockStrictRedisSetIfValue(...args),
}));

import { claimCronEmail, confirmCronEmail, releaseRejectedCronEmail } from "@/lib/cronEmailClaim";

describe("cron email delivery claims", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStrictRedisSet.mockResolvedValue("OK");
    mockStrictRedisGet.mockResolvedValue(null);
    mockStrictRedisDeleteIfValue.mockResolvedValue(true);
    mockStrictRedisSetIfValue.mockResolvedValue(true);
  });

  it("claims before sending and confirms only an existing claim", async () => {
    const claim = await claimCronEmail("delivery:1");
    expect(claim.status).toBe("claimed");
    if (claim.status !== "claimed") throw new Error("expected claimed status");
    expect(mockStrictRedisSet).toHaveBeenCalledWith(
      "delivery:1", `pending:${claim.token}`, { nx: true, ex: 31 * 86400 },
    );
    await confirmCronEmail("delivery:1", claim.token);
    expect(mockStrictRedisSetIfValue).toHaveBeenCalledWith(
      "delivery:1", `pending:${claim.token}`, "sent", 31 * 86400,
    );
  });

  it("skips a legacy or confirmed send without making a new claim", async () => {
    mockStrictRedisSet.mockResolvedValue(null);
    mockStrictRedisGet.mockResolvedValue("1");
    expect(await claimCronEmail("delivery:1")).toEqual({ status: "sent" });
  });

  it("does not replay an unresolved claim", async () => {
    mockStrictRedisSet.mockResolvedValue(null);
    mockStrictRedisGet.mockResolvedValue("pending");
    expect(await claimCronEmail("delivery:1")).toEqual({ status: "unresolved" });
  });

  it("fails closed on Redis errors or a missing claim at confirmation", async () => {
    mockStrictRedisSet.mockRejectedValueOnce(new Error("redis unavailable"));
    await expect(claimCronEmail("delivery:1")).rejects.toThrow("redis unavailable");
    mockStrictRedisSetIfValue.mockResolvedValueOnce(false);
    await expect(confirmCronEmail("delivery:1", "stale-token")).rejects.toThrow("could not be confirmed");
  });

  it("releases only an existing pending claim after definitive rejection", async () => {
    await releaseRejectedCronEmail("delivery:1", "owner-token");
    expect(mockStrictRedisDeleteIfValue).toHaveBeenCalledWith("delivery:1", "pending:owner-token");
    mockStrictRedisDeleteIfValue.mockResolvedValueOnce(false);
    await expect(releaseRejectedCronEmail("delivery:1", "stale-token")).rejects.toThrow("could not be released");
  });
});

it("recognises an old marker that the database returns as a number", async () => {
  mockStrictRedisSet.mockResolvedValue(null);
  mockStrictRedisGet.mockResolvedValue(1);
  await expect(claimCronEmail("delivery:old")).resolves.toEqual({ status: "sent" });
});
