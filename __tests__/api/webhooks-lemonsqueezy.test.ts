// __tests__/api/webhooks-lemonsqueezy.test.ts

const mockGrantPro = jest.fn();
const mockRevokePro = jest.fn();
const mockMarkEnded = jest.fn();
const mockEndedSince = jest.fn();
const mockVerify = jest.fn();
const mockDiscord = jest.fn();
const mockTrack = jest.fn();
const mockLogSubscriptionEvent = jest.fn();
const mockRedisSet = jest.fn();
const mockRedisIncr = jest.fn();
const mockRedisTtl = jest.fn();
const mockClaims = new Map<string, string>();

jest.mock("@/lib/lemonsqueezy", () => ({
  verifyLemonWebhook: (...args: unknown[]) => mockVerify(...args),
  grantPro: (...args: unknown[]) => mockGrantPro(...args),
  revokePro: (...args: unknown[]) => mockRevokePro(...args),
  markSubscriptionEnded: (...args: unknown[]) => mockMarkEnded(...args),
  endedSince: (...args: unknown[]) => mockEndedSince(...args),
  logSubscriptionEvent: (...args: unknown[]) => mockLogSubscriptionEvent(...args),
  lemonWebhookPayloadSchema: {
    parse: (data: unknown) => data,
  },
}));
jest.mock("@/lib/discord", () => ({
  sendDiscordAlert: (...args: unknown[]) => mockDiscord(...args),
}));
jest.mock("@/lib/analytics", () => ({
  trackServerEvent: (...args: unknown[]) => mockTrack(...args),
}));
jest.mock("@/lib/conversionTracking", () => ({
  trackTrialConversion: jest.fn(),
}));
jest.mock("@sentry/nextjs", () => ({
  withMonitor: (_name: string, callback: () => unknown) => callback(),
  captureException: jest.fn(),
}));
jest.mock("@/lib/redis", () => ({
  redis: {
    set: (...args: unknown[]) => mockRedisSet(...args),
    incr: (...args: unknown[]) => mockRedisIncr(...args),
    ttl: (...args: unknown[]) => mockRedisTtl(...args),
  },
  strictRedisSet: async (key: string, value: string) => {
    if (mockClaims.has(key)) return null;
    mockClaims.set(key, value);
    return "OK";
  },
  strictRedisGet: async (key: string) => mockClaims.get(key) ?? null,
  strictRedisSetIfValue: async (key: string, owner: string, value: string) => {
    if (mockClaims.get(key) !== owner) return false;
    mockClaims.set(key, value);
    return true;
  },
  strictRedisDeleteIfValue: async (key: string, owner: string) => {
    if (mockClaims.get(key) !== owner) return false;
    return mockClaims.delete(key);
  },
}));

import { NextRequest } from "next/server";
import { POST } from "@/app/api/webhooks/lemonsqueezy/route";

function makeRequest(payload: unknown, signature = "valid-sig"): NextRequest {
  return new NextRequest("http://localhost/api/webhooks/lemonsqueezy", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-signature": signature,
    },
    body: JSON.stringify(payload),
  });
}

const BASE_PAYLOAD = {
  meta: {
    event_name: "subscription_created",
    custom_data: { keza_email: "user@example.com" },
  },
  data: {
    id: "sub_123",
    attributes: {
      user_email: "user@example.com",
      status: "active",
      ends_at: null,
    },
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockClaims.clear();
  mockVerify.mockReturnValue(true);
  mockGrantPro.mockResolvedValue(undefined);
  mockRevokePro.mockResolvedValue(true);
  mockMarkEnded.mockResolvedValue(undefined);
  mockEndedSince.mockResolvedValue(false);
  mockDiscord.mockResolvedValue(undefined);
  mockTrack.mockResolvedValue(undefined);
  mockRedisSet.mockResolvedValue("OK");
  mockRedisIncr.mockResolvedValue(1);
  mockRedisTtl.mockResolvedValue(300);
});

describe("POST /api/webhooks/lemonsqueezy", () => {
  it("returns 401 when signature is invalid", async () => {
    mockVerify.mockReturnValue(false);
    const res = await POST(makeRequest(BASE_PAYLOAD));
    expect(res.status).toBe(401);
  });

  it("grants Pro on subscription_created", async () => {
    const res = await POST(makeRequest(BASE_PAYLOAD));
    expect(res.status).toBe(200);
    expect(mockGrantPro).toHaveBeenCalledWith("user@example.com", "sub_123");
  });

  it("acknowledges a completed delivery without repeating its effects", async () => {
    expect((await POST(makeRequest(BASE_PAYLOAD))).status).toBe(200);
    expect((await POST(makeRequest(BASE_PAYLOAD))).status).toBe(200);
    expect(mockGrantPro).toHaveBeenCalledTimes(1);
    expect(mockDiscord).toHaveBeenCalledTimes(1);
  });

  it("asks a concurrent delivery to retry until the owner completes", async () => {
    let finishGrant!: () => void;
    let grantStarted!: () => void;
    const started = new Promise<void>(resolve => { grantStarted = resolve; });
    mockGrantPro.mockImplementationOnce(() => {
      grantStarted();
      return new Promise<void>(resolve => { finishGrant = resolve; });
    });
    const first = POST(makeRequest(BASE_PAYLOAD));
    await started;
    try {
      expect((await POST(makeRequest(BASE_PAYLOAD))).status).toBe(503);
      expect(mockGrantPro).toHaveBeenCalledTimes(1);
    } finally {
      finishGrant();
      await first;
    }
  });

  it("processes distinct updates to the same subscription", async () => {
    for (const updated_at of ["2026-12-12T00:00:00Z", "2026-12-13T00:00:00Z"]) {
      const payload = {
        meta: { event_name: "subscription_updated" },
        data: { ...BASE_PAYLOAD.data, attributes: { ...BASE_PAYLOAD.data.attributes, updated_at } },
      };
      expect((await POST(makeRequest(payload))).status).toBe(200);
    }
    expect(mockGrantPro).toHaveBeenCalledTimes(2);
  });

  it("returns a retryable response when persisting a grant fails", async () => {
    mockGrantPro.mockRejectedValueOnce(new Error("Write failed"));
    const res = await POST(makeRequest(BASE_PAYLOAD));
    expect(res.status).toBe(503);
    expect(mockDiscord).not.toHaveBeenCalled();
    expect((await POST(makeRequest(BASE_PAYLOAD))).status).toBe(200);
    expect(mockGrantPro).toHaveBeenCalledTimes(2);
  });

  it("grants Pro on subscription_resumed", async () => {
    const payload = { ...BASE_PAYLOAD, meta: { ...BASE_PAYLOAD.meta, event_name: "subscription_resumed" } };
    const res = await POST(makeRequest(payload));
    expect(res.status).toBe(200);
    expect(mockGrantPro).toHaveBeenCalledWith("user@example.com", "sub_123");
  });

  it("revokes Pro on subscription_cancelled", async () => {
    const payload = { ...BASE_PAYLOAD, meta: { ...BASE_PAYLOAD.meta, event_name: "subscription_cancelled" } };
    const res = await POST(makeRequest(payload));
    expect(res.status).toBe(200);
    expect(mockRevokePro).toHaveBeenCalledWith("user@example.com", "sub_123");
  });

  it("acknowledges a stale cancellation without sending cancellation notifications", async () => {
    mockRevokePro.mockResolvedValue(false);
    const payload = { ...BASE_PAYLOAD, meta: { event_name: "subscription_cancelled" } };
    expect((await POST(makeRequest(payload))).status).toBe(200);
    expect(mockDiscord).not.toHaveBeenCalled();
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it("revokes Pro on subscription_expired", async () => {
    const payload = { ...BASE_PAYLOAD, meta: { ...BASE_PAYLOAD.meta, event_name: "subscription_expired" } };
    const res = await POST(makeRequest(payload));
    expect(res.status).toBe(200);
    expect(mockRevokePro).toHaveBeenCalledWith("user@example.com", "sub_123");
  });

  it("uses user_email when custom_data has no keza_email", async () => {
    const payload = { ...BASE_PAYLOAD, meta: { event_name: "subscription_created" } };
    const res = await POST(makeRequest(payload));
    expect(res.status).toBe(200);
    expect(mockGrantPro).toHaveBeenCalledWith("user@example.com", "sub_123");
  });

  it("returns 400 when JSON is invalid", async () => {
    const req = new NextRequest("http://localhost/api/webhooks/lemonsqueezy", {
      method: "POST",
      headers: { "x-signature": "sig" },
      body: "not-json",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});

describe("events arriving out of order", () => {
  it("records the end of a subscription even before it was ever activated", async () => {
    mockRevokePro.mockResolvedValue(false);
    await POST(makeRequest({ ...BASE_PAYLOAD, meta: { ...BASE_PAYLOAD.meta, event_name: "subscription_expired" } }));
    expect(mockMarkEnded).toHaveBeenCalledWith("sub_123", undefined);
  });

  it("does not restore Pro from an activation retried after the end", async () => {
    mockEndedSince.mockResolvedValue(true);
    const res = await POST(makeRequest(BASE_PAYLOAD));
    expect(res.status).toBe(200);
    expect(mockGrantPro).not.toHaveBeenCalled();
  });
});
