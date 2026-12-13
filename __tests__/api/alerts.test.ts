import { POST } from "@/app/api/alerts/route";
import { NextRequest } from "next/server";
import { getAlertsByEmail } from "@/lib/alerts";
import { getTrialStatus } from "@/lib/lemonsqueezy";

// Mock dependencies
jest.mock("@/lib/alerts", () => ({
  createAlert: jest.fn(async (params) => ({
    id: "alt_test123",
    email: params.email,
    from: params.from,
    to: params.to,
    cabin: params.cabin,
    basePrice: params.currentPrice,
    targetPrice: params.targetPrice || params.currentPrice * 0.9,
    createdAt: new Date().toISOString(),
    notifCount: 0,
    active: true,
    notifFrequency: params.notifFrequency || "instant",
    milesAlert: params.milesAlert,
  })),
  getAlertsByEmail: jest.fn(async () => []),
  sendAlertConfirmationEmail: jest.fn(async () => true),
  getAlertById: jest.fn(),
  updateAlertFrequency: jest.fn(),
}));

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
    jest.mocked(getAlertsByEmail).mockResolvedValueOnce(
      Array.from({ length: 3 }, () => ({ active: true, from: "CDG", to: "JFK" })) as Awaited<ReturnType<typeof getAlertsByEmail>>,
    );
    jest.mocked(getTrialStatus).mockResolvedValueOnce({ createdAt: new Date(0).toISOString(), expiresAt: new Date(Date.now() + 60000).toISOString() });
    const response = await POST(new NextRequest("http://localhost/api/alerts", {
      method: "POST",
      body: JSON.stringify({ email: "user@example.com", from: "SIN", to: "LAX", currentPrice: 500 }),
    }));
    expect(response.status).toBe(429);
  });

  it.each([true, false])("applies the paid quota only while the trial is active (%s)", async (active) => {
    mockSession.mockResolvedValue({ user: { email: "user@example.com" } });
    jest.mocked(getAlertsByEmail).mockResolvedValueOnce(
      Array.from({ length: 3 }, () => ({ active: true, from: "CDG", to: "JFK" })) as Awaited<ReturnType<typeof getAlertsByEmail>>,
    );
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
