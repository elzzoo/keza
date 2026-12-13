// __tests__/lib/lemonsqueezy.test.ts

const mockGet = jest.fn();
const mockSet = jest.fn();
const mockCompareSet = jest.fn();

jest.mock("@/lib/redis", () => ({
  strictRedisSetIfValue: (...args: unknown[]) => mockCompareSet(...args),
  redis: {
    get: (...args: unknown[]) => mockGet(...args),
    set: (...args: unknown[]) => mockSet(...args),
  },
}));

const mockSentryWithScope = jest.fn();
const mockSentryCaptureMessage = jest.fn();
const mockConsoleLog = jest.fn();

jest.mock("@sentry/nextjs", () => ({
  withScope: (cb: (scope: Record<string, unknown>) => void) => mockSentryWithScope(cb),
  captureMessage: (...args: unknown[]) => mockSentryCaptureMessage(...args),
}));

// Mock console.log
global.console.log = mockConsoleLog;

const mockFetch = jest.fn();
global.fetch = mockFetch;

import {
  isProUser,
  grantPro,
  revokePro,
  verifyLemonWebhook,
  createCheckoutUrl,
  logSubscriptionEvent,
} from "@/lib/lemonsqueezy";
import crypto from "crypto";

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
});

describe("isProUser", () => {
  it("returns false when no key in Redis", async () => {
    mockGet.mockResolvedValue(null);
    expect(await isProUser("user@example.com")).toBe(false);
  });

  it("returns false when value is 'cancelled'", async () => {
    mockGet.mockResolvedValue("cancelled");
    expect(await isProUser("user@example.com")).toBe(false);
  });

  it("returns true when subscription ID is stored", async () => {
    mockGet.mockResolvedValue("sub_123");
    expect(await isProUser("user@example.com")).toBe(true);
  });

  it("normalises email to lowercase", async () => {
    mockGet.mockResolvedValue("sub_abc");
    await isProUser("User@EXAMPLE.com");
    expect(mockGet).toHaveBeenCalledWith("keza:pro:user@example.com");
  });

  it("returns false (fail open) when Redis throws", async () => {
    mockGet.mockRejectedValue(new Error("redis down"));
    expect(await isProUser("user@example.com")).toBe(false);
  });
});

describe("grantPro", () => {
  it.each(["ERROR", null])("rejects an unconfirmed write (%s)", async (result) => {
    mockSet.mockResolvedValue(result);
    await expect(grantPro("user@example.com", "sub_xyz")).rejects.toThrow();
  });

  it("sets the subscription ID in Redis", async () => {
    mockSet.mockResolvedValue("OK");
    await grantPro("user@example.com", "sub_xyz");
    expect(mockSet).toHaveBeenCalledWith("keza:pro:user@example.com", "sub_xyz");
  });
});

describe("revokePro", () => {
  it("atomically cancels only the matching subscription", async () => {
    let stored = "sub_new";
    mockCompareSet.mockImplementation(async (_key, expected, value) => {
      if (stored !== expected) return false;
      stored = value;
      return true;
    });
    await expect(revokePro("user@example.com", "sub_old")).resolves.toBe(false);
    expect(stored).toBe("sub_new");
    await expect(revokePro("user@example.com", "sub_new")).resolves.toBe(true);
    expect(stored).toBe("cancelled");
    expect(mockCompareSet).toHaveBeenCalledWith("keza:pro:user@example.com", "sub_old", "cancelled");
    expect(mockSet).not.toHaveBeenCalled();
  });
});

describe("verifyLemonWebhook", () => {
  it("returns false when secret is not configured", () => {
    delete process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
    expect(verifyLemonWebhook("body", "sig")).toBe(false);
  });

  it("returns true for a valid HMAC-SHA256 signature", () => {
    const secret = "test-secret-xyz";
    process.env.LEMONSQUEEZY_WEBHOOK_SECRET = secret;
    const body = JSON.stringify({ event: "subscription_created" });
    const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyLemonWebhook(body, sig)).toBe(true);
  });

  it("returns false for an invalid signature", () => {
    process.env.LEMONSQUEEZY_WEBHOOK_SECRET = "test-secret-xyz";
    expect(verifyLemonWebhook("body", "bad-signature")).toBe(false);
  });
});

describe("createCheckoutUrl", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.LEMONSQUEEZY_API_KEY = "test-key";
    process.env.LEMONSQUEEZY_STORE_ID = "store-123";
    process.env.LEMONSQUEEZY_VARIANT_ID = "variant-456";
    process.env.NEXT_PUBLIC_APP_URL = "https://test.keza.app";
  });

  it("throws when API key is not configured", async () => {
    delete process.env.LEMONSQUEEZY_API_KEY;
    await expect(createCheckoutUrl("user@example.com")).rejects.toThrow(
      "Lemon Squeezy env vars not configured"
    );
  });

  it("returns checkout URL on success", async () => {
    const mockUrl = "https://checkout.lemonsqueezy.com/abc123";
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: { attributes: { url: mockUrl } },
      }),
    });

    const result = await createCheckoutUrl("user@example.com");
    expect(result).toBe(mockUrl);
    expect(mockSentryCaptureMessage).not.toHaveBeenCalled();
  });

  it("reports only the HTTP status on provider failure", async () => {
    const setContext = jest.fn();
    const text = jest.fn().mockResolvedValue("Invalid user@example.com");
    mockFetch.mockResolvedValue({ ok: false, status: 422, text });
    mockSentryWithScope.mockImplementation((callback) => callback({ setTag: jest.fn(), setContext }));

    await expect(createCheckoutUrl("user@example.com")).rejects.toThrow(/^Lemon Squeezy checkout failed: 422$/);
    expect(setContext).toHaveBeenCalledWith("lemon_squeezy_error", { status: 422 });
    expect(mockSentryCaptureMessage).toHaveBeenCalledWith("Lemon Squeezy checkout failed: 422", "error");
    expect(text).not.toHaveBeenCalled();
  });

  it("sets 'api' tag to 'lemonsqueezy' on checkout failure", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => "Unauthorized",
    });

    mockSentryWithScope.mockImplementation((cb: (scope: Record<string, unknown>) => void) => {
      const mockScope = {
        setTag: jest.fn(),
        setContext: jest.fn(),
      };
      cb(mockScope);
      // Verify that setTag was called with correct values
      expect(mockScope.setTag).toHaveBeenCalledWith("api", "lemonsqueezy");
      return mockScope;
    });

    try {
      await createCheckoutUrl("user@example.com");
    } catch {
      // Expected to throw
    }

    expect(mockSentryWithScope).toHaveBeenCalled();
  });

});

describe("logSubscriptionEvent", () => {
  it("includes subscription details without an email in its Sentry event", () => {
    const details = { subscriptionId: "sub_456", status: "active" };
    logSubscriptionEvent("updated", details);
    expect(mockSentryCaptureMessage).toHaveBeenCalledWith(
      "Pro subscription event: updated",
      { level: "info", extra: details },
    );
  });
});
