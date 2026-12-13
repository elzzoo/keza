import { POST } from "@/app/api/alerts/route";
import { NextRequest } from "next/server";
import type { PriceAlert } from "@/lib/alerts";
import { sendAlertConfirmationEmail } from "@/lib/alerts";
import { strictRedisEval } from "@/lib/redis";
import { rateLimitResponse } from "@/lib/ratelimit";
import { requestPriceAlertConfirmation } from "@/lib/priceAlertConfirmation";
import { getReferralCredits } from "@/lib/referral";
import { getTrialStatus } from "@/lib/lemonsqueezy";

jest.mock("@/lib/priceAlertConfirmation", () => ({ requestPriceAlertConfirmation: jest.fn() }));

// Mock dependencies
jest.mock("@/lib/alerts", () => ({
  ...jest.requireActual("@/lib/alerts"),
  sendAlertConfirmationEmail: jest.fn(async () => true),
}));

jest.mock("@/lib/redis", () => ({
  prefixRedisKey: (key: string) => `test:${key}`,
  strictRedisEval: jest.fn(),
}));

const stored = new Map<string, PriceAlert[]>();
function seedAlerts(email: string, count: number) {
  stored.set(email, Array.from({ length: count }, (_, i) => ({
    id: `alt_existing_${i}`, email, from: "SIN", to: ["CDG", "JFK", "DXB"][i],
    cabin: "economy", active: true,
  } as PriceAlert)));
}

beforeEach(() => {
  jest.clearAllMocks();
  stored.clear();
  mockSession.mockResolvedValue({ user: { email: "user@example.com" } });
  jest.mocked(strictRedisEval).mockImplementation(async <T>(_script: string, keys: string[], args: (string | number)[]) => {
    const alert: PriceAlert = JSON.parse(String(args[0]));
    expect(keys).toEqual([
      `keza:alert:${alert.id}`, `keza:alerts:email:${alert.email}`,
      `keza:alerts:route:${alert.from}:${alert.to}`, "keza:alerts:routes",
    ]);
    expect(args[1]).toBe("test:keza:alert:");
    const existing = stored.get(alert.email) ?? [];
    const limit = Number(args[4]);
    if (limit >= 0 && existing.length >= limit) return ["limit", existing.length] as T;
    const duplicate = existing.find((other) => other.from === alert.from && other.to === alert.to && other.cabin === alert.cabin);
    if (duplicate) return ["duplicate", duplicate.id] as T;
    stored.set(alert.email, [...existing, alert]);
    return ["created", existing.length] as T;
  });
});

jest.mock("@/lib/lemonsqueezy", () => ({
  isProUser: jest.fn(async () => false),
  getTrialStatus: jest.fn(async () => null),
}));

const mockSession = jest.fn();
jest.mock("next-auth", () => ({ getServerSession: () => mockSession() }));
jest.mock("@/lib/auth", () => ({ authOptions: {}, safeCompare: (a: string, b: string) => a === b, hasCronSecret: () => false }));

jest.mock("@/lib/referral", () => ({
  getReferralCredits: jest.fn(async () => 0),
  processReferralConversion: jest.fn(),
}));

jest.mock("@/lib/ratelimit", () => ({
  rateLimitResponse: jest.fn(() => null),
}));

jest.mock("@/lib/analytics", () => ({
  trackServerEvent: jest.fn(),
}));

describe("POST /api/alerts with milesAlert", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not lift the quota for a visitor who typed someone else's address", async () => {
    mockSession.mockResolvedValue({ user: { email: "attacker@example.com" } });
    seedAlerts("user@example.com", 3);
    const response = await POST(new NextRequest("http://localhost/api/alerts", {
      method: "POST",
      body: JSON.stringify({ email: "user@example.com", from: "SIN", to: "LAX", currentPrice: 500 }),
    }));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ ok: true, pending: true });
    expect(requestPriceAlertConfirmation).toHaveBeenCalledTimes(1);
    expect(getReferralCredits).not.toHaveBeenCalled();
    expect(sendAlertConfirmationEmail).not.toHaveBeenCalled();
    expect(strictRedisEval).not.toHaveBeenCalled();
  });

  it.each([true, false])("applies the paid quota only while the trial is active (%s)", async (active) => {
    mockSession.mockResolvedValue({ user: { email: "user@example.com" } });
    seedAlerts("user@example.com", 3);
    jest.mocked(getTrialStatus).mockResolvedValueOnce({
      createdAt: new Date(0).toISOString(),
      expiresAt: new Date(Date.now() + (active ? 60000 : -60000)).toISOString(),
    });
    const response = await POST(new NextRequest("http://localhost/api/alerts", {
      method: "POST",
      body: JSON.stringify({ email: "user@example.com", from: "SIN", to: "LAX", currentPrice: 500 }),
    }));
    expect(response.status).toBe(active ? 201 : 429);
  });

  it("should accept milesAlert payload", async () => {
    const mockRequest = new Request("http://localhost:3000/api/alerts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: "user@example.com",
        from: "SIN",
        to: "LAX",
        cabin: "business",
        currentPrice: 2000,
        milesAlert: {
          program: "Singapore KrisFlyer",
          targetCpp: 1.5,
          baseCpp: 1.2,
        },
      }),
    }) as unknown as NextRequest;

    const response = await POST(mockRequest);
    const data = await response.json();

    expect([200, 201]).toContain(response.status);
    expect(data.ok).toBe(true);
    expect(data.alert.milesAlert).toBeDefined();
    expect(data.alert.milesAlert.program).toBe("Singapore KrisFlyer");
    expect(data.alert.milesAlert.targetCpp).toBe(1.5);
    expect(data.alert.milesAlert.baseCpp).toBe(1.2);
  });

  it("should reject invalid milesAlert with targetCpp >20", async () => {
    const mockRequest = new Request("http://localhost:3000/api/alerts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: "user@example.com",
        from: "SIN",
        to: "LAX",
        cabin: "business",
        currentPrice: 2000,
        milesAlert: {
          program: "Singapore KrisFlyer",
          targetCpp: 25, // > 20
          baseCpp: 1.2,
        },
      }),
    }) as unknown as NextRequest;

    const response = await POST(mockRequest);
    const data = await response.json();

    // Should create alert but without milesAlert (validation failed)
    expect(data.alert.milesAlert).toBeUndefined();
  });

  it("should reject invalid milesAlert with targetCpp <= 0", async () => {
    const mockRequest = new Request("http://localhost:3000/api/alerts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: "user@example.com",
        from: "SIN",
        to: "LAX",
        cabin: "business",
        currentPrice: 2000,
        milesAlert: {
          program: "Singapore KrisFlyer",
          targetCpp: 0,
          baseCpp: 1.2,
        },
      }),
    }) as unknown as NextRequest;

    const response = await POST(mockRequest);
    const data = await response.json();

    // Should create alert but without milesAlert
    expect(data.alert.milesAlert).toBeUndefined();
  });

  it("should reject invalid milesAlert with empty program", async () => {
    const mockRequest = new Request("http://localhost:3000/api/alerts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: "user@example.com",
        from: "SIN",
        to: "LAX",
        cabin: "business",
        currentPrice: 2000,
        milesAlert: {
          program: "",
          targetCpp: 1.5,
          baseCpp: 1.2,
        },
      }),
    }) as unknown as NextRequest;

    const response = await POST(mockRequest);
    const data = await response.json();

    // Should create alert but without milesAlert
    expect(data.alert.milesAlert).toBeUndefined();
  });

  it("should accept milesAlert with valid targetCpp range (0.1 to 20)", async () => {
    const validRanges = [0.1, 1.0, 1.5, 5.0, 10.0, 20.0];

    for (const cpp of validRanges) {
      mockSession.mockResolvedValue({ user: { email: `range-${cpp}@example.com` } });
      const mockRequest = new Request("http://localhost:3000/api/alerts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: `range-${cpp}@example.com`,
          from: "SIN",
          to: "LAX",
          cabin: "business",
          currentPrice: 2000,
          milesAlert: {
            program: "Singapore KrisFlyer",
            targetCpp: cpp,
            baseCpp: 1.2,
          },
        }),
      }) as unknown as NextRequest;

      const response = await POST(mockRequest);
      const data = await response.json();

      expect(data.alert.milesAlert).toBeDefined();
      expect(data.alert.milesAlert.targetCpp).toBe(cpp);
    }
  });

  it("should handle missing milesAlert (backward compatibility)", async () => {
    const mockRequest = new Request("http://localhost:3000/api/alerts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: "user@example.com",
        from: "SIN",
        to: "LAX",
        cabin: "business",
        currentPrice: 2000,
        // No milesAlert property
      }),
    }) as unknown as NextRequest;

    const response = await POST(mockRequest);
    const data = await response.json();

    expect(data.alert.milesAlert).toBeUndefined();
    expect(data.ok).toBe(true);
  });

  it("should validate baseCpp is a number", async () => {
    const mockRequest = new Request("http://localhost:3000/api/alerts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: "user@example.com",
        from: "SIN",
        to: "LAX",
        cabin: "business",
        currentPrice: 2000,
        milesAlert: {
          program: "Singapore KrisFlyer",
          targetCpp: 1.5,
          baseCpp: "not-a-number",
        },
      }),
    }) as unknown as NextRequest;

    const response = await POST(mockRequest);
    const data = await response.json();

    // Should create alert but without milesAlert
    expect(data.alert.milesAlert).toBeUndefined();
  });

  it("returns 400 (not 500) for malformed JSON", async () => {
    // request.json() throws a SyntaxError on unparseable bodies — a client
    // error, but it used to fall into the catch-all and come back as a 500
    // "Internal server error" like a real backend failure.
    const mockRequest = new Request("http://localhost:3000/api/alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ not valid json",
    }) as unknown as NextRequest;

    const response = await POST(mockRequest);
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBe("Invalid JSON body");
  });
});

it("allows only one concurrent creation when one free slot remains", async () => {
  mockSession.mockResolvedValue({ user: { email: "quota@example.com" } });
  const secondRequest = (to: string) => new NextRequest("http://localhost/api/alerts", {
    method: "POST",
    body: JSON.stringify({ email: "quota@example.com", from: "SIN", to, currentPrice: 500 }),
  });
  seedAlerts("quota@example.com", 2);
  const responses = await Promise.all([POST(secondRequest("LAX")), POST(secondRequest("LHR"))]);
  expect(responses.map((response) => response.status).sort()).toEqual([201, 429]);
  expect(stored.get("quota@example.com")).toHaveLength(3);
  expect(sendAlertConfirmationEmail).toHaveBeenCalledTimes(1);
});

it("rejects concurrent duplicate routes even when the cabin was omitted", async () => {
  mockSession.mockResolvedValue({ user: { email: "duplicate@example.com" } });
  const request = () => new NextRequest("http://localhost/api/alerts", {
    method: "POST",
    body: JSON.stringify({ email: "duplicate@example.com", from: "SIN", to: "LAX", currentPrice: 500 }),
  });
  const responses = await Promise.all([POST(request()), POST(request())]);
  expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
});

it("passes referral credits to the atomic quota and fails closed when the store is unavailable", async () => {
  mockSession.mockResolvedValue({ user: { email: "new@example.com" } });
  jest.mocked(getReferralCredits).mockResolvedValueOnce(2);
  jest.mocked(strictRedisEval).mockRejectedValueOnce(new Error("offline storage unavailable"));
  const response = await POST(new NextRequest("http://localhost/api/alerts", {
    method: "POST",
    body: JSON.stringify({ email: "NEW@example.com", from: "SIN", to: "LAX", currentPrice: 500 }),
  }));
  expect(jest.mocked(strictRedisEval).mock.calls[0][2][4]).toBe(5);
  expect(response.status).toBe(503);
  expect(sendAlertConfirmationEmail).not.toHaveBeenCalled();
});

it.each(["Redis offline", "Provider rejected email"])("returns 503 when issuing a link fails (%s)", async (message) => {
  mockSession.mockResolvedValue(null);
  jest.mocked(requestPriceAlertConfirmation).mockRejectedValueOnce(new Error(message));
  const response = await POST(new NextRequest("http://localhost/api/alerts", {
    method: "POST",
    body: JSON.stringify({ email: "user@example.com", from: "SIN", to: "LAX", currentPrice: 500 }),
  }));
  expect(response.status).toBe(503);
  expect(strictRedisEval).not.toHaveBeenCalled();
});

it("fails closed when the IP limiter cannot reach Redis", async () => {
  jest.mocked(rateLimitResponse).mockRejectedValueOnce(new Error("offline"));
  const response = await POST(new NextRequest("http://localhost/api/alerts", {
    method: "POST",
    body: JSON.stringify({ email: "user@example.com", from: "SIN", to: "LAX", currentPrice: 500 }),
  }));
  expect(response.status).toBe(503);
  expect(requestPriceAlertConfirmation).not.toHaveBeenCalled();
  expect(strictRedisEval).not.toHaveBeenCalled();
});
