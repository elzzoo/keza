const mockSet = jest.fn();
const mockSadd = jest.fn();

jest.mock("@/lib/redis", () => ({
  redis: { set: (...args: unknown[]) => mockSet(...args), sadd: (...args: unknown[]) => mockSadd(...args) },
}));

import { grantTrialIfNew, revokeTrial } from "@/lib/lemonsqueezy";

describe("revoked Pro trial", () => {
  beforeEach(() => {
    mockSet.mockReset();
    mockSadd.mockReset();
  });

  it("keeps an expired record so a revoked trial cannot be granted again", async () => {
    const records = new Map<string, string>();
    mockSet.mockImplementation(async (key: string, value: string, options?: { nx?: boolean }) => {
      if (options?.nx && records.has(key)) return null;
      records.set(key, value);
      return "OK";
    });
    mockSadd.mockResolvedValue(1);

    expect(await grantTrialIfNew("Alex@Example.com")).toBe(true);
    await revokeTrial("alex@example.com");
    expect(await grantTrialIfNew("alex@example.com")).toBe(false);

    const stored = JSON.parse(records.get("keza:pro:trial:alex@example.com") ?? "null");
    expect(Date.parse(stored.expiresAt)).toBeLessThanOrEqual(Date.now());
    expect(mockSadd).toHaveBeenCalledTimes(1);
  });

  it("does not replace an expired trial or enqueue another reminder", async () => {
    const key = "keza:pro:trial:alex@example.com";
    const expired = JSON.stringify({ createdAt: "2020-01-01T00:00:00.000Z", expiresAt: "2020-01-08T00:00:00.000Z" });
    const records = new Map([[key, expired]]);
    mockSet.mockImplementation(async (writeKey: string, value: string, options?: { nx?: boolean }) => {
      if (options?.nx && records.has(writeKey)) return null;
      records.set(writeKey, value);
      return "OK";
    });

    expect(await grantTrialIfNew("alex@example.com")).toBe(false);
    expect(mockSet).toHaveBeenCalledWith(
      key,
      expect.any(String),
      { nx: true },
    );
    expect(records.get(key)).toBe(expired);
    expect(mockSadd).not.toHaveBeenCalled();
  });

  it("grants only once when two sign-ins race", async () => {
    let claimed = false;
    mockSet.mockImplementation(async (_key: string, _value: string, options?: { nx?: boolean }) => {
      if (!options?.nx || claimed) return null;
      claimed = true;
      return "OK";
    });
    mockSadd.mockResolvedValue(1);

    const granted = await Promise.all([
      grantTrialIfNew("alex@example.com"),
      grantTrialIfNew("ALEX@example.com"),
    ]);

    expect(granted.sort()).toEqual([false, true]);
    expect(mockSadd).toHaveBeenCalledTimes(1);
  });

  it("does not claim a grant when Redis rejects the write", async () => {
    mockSet.mockRejectedValue(new Error("Redis unavailable"));

    expect(await grantTrialIfNew("alex@example.com")).toBe(false);
    expect(mockSadd).not.toHaveBeenCalled();
  });
});
