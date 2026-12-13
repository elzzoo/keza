const mockGetAllActiveRoutes = jest.fn();
const mockGetAlertsByRoute = jest.fn();
const mockSendOnboardingJ3Email = jest.fn();
const mockSendOnboardingJ7Email = jest.fn();
const mockFetchCalendarPrices = jest.fn();
const mockRedisSet = jest.fn();
const mockRedisGet = jest.fn();
const mockRedisIncr = jest.fn();
const mockRedisTtl = jest.fn();
const mockRedisCompareDel = jest.fn();
const mockRedisCompareSet = jest.fn();

jest.mock("@/lib/alerts", () => ({
  getAllActiveRoutes: (...args: unknown[]) => mockGetAllActiveRoutes(...args),
  getAlertsByRoute: (...args: unknown[]) => mockGetAlertsByRoute(...args),
  sendOnboardingJ3Email: (...args: unknown[]) => mockSendOnboardingJ3Email(...args),
  sendOnboardingJ7Email: (...args: unknown[]) => mockSendOnboardingJ7Email(...args),
}));

jest.mock("@/lib/engine", () => ({
  fetchCalendarPrices: (...args: unknown[]) => mockFetchCalendarPrices(...args),
  CABIN_MULTIPLIER: { economy: 1.0, premium: 1.8, business: 4.0, first: 6.5 },
}));

jest.mock("@/lib/redis", () => ({
  strictRedisSet: (...args: unknown[]) => mockRedisSet(...args),
  strictRedisGet: (...args: unknown[]) => mockRedisGet(...args),
  strictRedisDeleteIfValue: (...args: unknown[]) => mockRedisCompareDel(...args),
  strictRedisSetIfValue: (...args: unknown[]) => mockRedisCompareSet(...args),
  redis: {
    set: (...args: unknown[]) => mockRedisSet(...args),
    get: (...args: unknown[]) => mockRedisGet(...args),
    incr: (...args: unknown[]) => mockRedisIncr(...args),
    ttl: (...args: unknown[]) => mockRedisTtl(...args),
  },
}));

jest.mock("@/lib/logger", () => ({
  logError: jest.fn(),
  logWarn: jest.fn(),
}));

import { NextRequest } from "next/server";
import { GET } from "@/app/api/cron/onboarding/route";
import { DefinitiveEmailRejectionError } from "@/lib/emailDeliveryError";

const OLD_ENV = process.env;

function makeRequest(secret?: string): NextRequest {
  return new NextRequest("http://localhost/api/cron/onboarding", {
    headers: secret ? { authorization: `Bearer ${secret}` } : undefined,
  });
}

const BASE_ALERT = {
  id: "alt_onboard_test",
  email: "user@example.com",
  from: "DSS",
  to: "CDG",
  cabin: "economy" as const,
  basePrice: 600,
  targetPrice: 450,
  notifCount: 0,
  notifFrequency: "instant" as const,
  active: true,
};

describe("GET /api/cron/onboarding", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV, CRON_SECRET: "test-cron-secret", RESEND_API_KEY: "re_test" };
    // Default: not yet sent
    mockRedisSet.mockResolvedValue("OK");
    mockRedisGet.mockResolvedValue(null);
    mockRedisIncr.mockResolvedValue(1);
    mockRedisTtl.mockResolvedValue(300);
    mockRedisCompareDel.mockResolvedValue(true);
    mockRedisCompareSet.mockResolvedValue(true);
    mockFetchCalendarPrices.mockResolvedValue([]);
    mockGetAllActiveRoutes.mockResolvedValue(["DSS:CDG"]);
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it("returns 401 when no secret is provided", async () => {
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
  });

  it("does not claim an onboarding email without an email provider key", async () => {
    delete process.env.RESEND_API_KEY;
    const res = await GET(makeRequest("test-cron-secret"));
    expect(res.status).toBe(503);
    expect(mockGetAllActiveRoutes).not.toHaveBeenCalled();
    expect(mockRedisSet).not.toHaveBeenCalledWith(
      expect.stringContaining("onboarding:"),
      expect.stringMatching(/^pending:/),
      expect.anything(),
    );
  });

  it("sends J3 email and sets Redis flag for alert in 72h window", async () => {
    const createdAt = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);
    mockFetchCalendarPrices
      .mockResolvedValueOnce([{ date: "2026-04-10", price: 400, stops: 0 }])
      .mockResolvedValueOnce([{ date: "2026-05-10", price: 500, stops: 0 }]);
    mockSendOnboardingJ3Email.mockResolvedValue(true);

    const res = await GET(makeRequest("test-cron-secret"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.j3Sent).toBe(1);
    expect(body.j7Sent).toBe(0);
    expect(mockGetAllActiveRoutes).toHaveBeenCalledWith({ strictRedisFallback: true });
    expect(mockGetAlertsByRoute).toHaveBeenCalledWith("DSS", "CDG", { strictRedisFallback: true });
    expect(mockSendOnboardingJ3Email).toHaveBeenCalledWith(
      expect.objectContaining({ id: "alt_onboard_test" }),
      400, // economy multiplier = 1.0, min(400,500) = 400
      "keza:onboarding:alt_onboard_test:j3",
    );
    expect(mockRedisCompareSet).toHaveBeenCalledWith(
      "keza:onboarding:alt_onboard_test:j3",
      expect.stringMatching(/^pending:/),
      "sent",
      31 * 86400,
    );
  });

  it("sends J7 email and sets Redis flag for alert in 168h window", async () => {
    const createdAt = new Date(Date.now() - 168 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);
    mockSendOnboardingJ7Email.mockResolvedValue(true);

    const res = await GET(makeRequest("test-cron-secret"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.j7Sent).toBe(1);
    expect(body.j3Sent).toBe(0);
    expect(mockSendOnboardingJ7Email).toHaveBeenCalledWith(
      expect.objectContaining({ id: "alt_onboard_test" }),
      "keza:onboarding:alt_onboard_test:j7",
    );
    expect(mockRedisCompareSet).toHaveBeenCalledWith(
      "keza:onboarding:alt_onboard_test:j7",
      expect.stringMatching(/^pending:/),
      "sent",
      31 * 86400,
    );
  });

  it("sends no emails for alert only 24h old (outside both windows)", async () => {
    const createdAt = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);

    const res = await GET(makeRequest("test-cron-secret"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.j3Sent).toBe(0);
    expect(body.j7Sent).toBe(0);
    expect(mockSendOnboardingJ3Email).not.toHaveBeenCalled();
    expect(mockSendOnboardingJ7Email).not.toHaveBeenCalled();
  });

  it("skips J3 email if Redis flag already set (dedup)", async () => {
    const createdAt = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);
    mockRedisSet.mockImplementation(async (key: string, _value: unknown, options?: { nx?: boolean }) =>
      key === "keza:onboarding:alt_onboard_test:j3" && options?.nx ? null : "OK");
    mockRedisGet.mockImplementation(async (key: string) =>
      key === "keza:onboarding:alt_onboard_test:j3" ? "1" : null);

    const res = await GET(makeRequest("test-cron-secret"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.j3Sent).toBe(0);
    expect(mockSendOnboardingJ3Email).not.toHaveBeenCalled();
    expect(mockFetchCalendarPrices).not.toHaveBeenCalled();
  });

  it("does not replay a pending J3 delivery after an uncertain result", async () => {
    const createdAt = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);
    mockRedisSet.mockImplementation(async (key: string, _value: unknown, options?: { nx?: boolean }) =>
      key === "keza:onboarding:alt_onboard_test:j3" && options?.nx ? null : "OK");
    mockRedisGet.mockImplementation(async (key: string) =>
      key === "keza:onboarding:alt_onboard_test:j3" ? "pending" : null);

    const res = await GET(makeRequest("test-cron-secret"));
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.errors).toContain("alt_onboard_test: J3 delivery requires reconciliation");
    expect(mockSendOnboardingJ3Email).not.toHaveBeenCalled();
  });

  it("does not resend J3 if confirmation of an accepted email fails", async () => {
    const createdAt = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);
    mockSendOnboardingJ3Email.mockResolvedValue(true);
    let claimed = false;
    mockRedisSet.mockImplementation(async (key: string, _value: unknown, options?: { nx?: boolean; xx?: boolean }) => {
      if (key === "keza:onboarding:alt_onboard_test:j3") {
        if (options?.nx) {
          if (claimed) return null;
          claimed = true;
          return "OK";
        }
        if (options?.xx) return null;
      }
      return "OK";
    });
    mockRedisGet.mockImplementation(async (key: string) =>
      key === "keza:onboarding:alt_onboard_test:j3" && claimed ? "pending" : null);
    mockRedisCompareSet.mockResolvedValue(false);
    const request = makeRequest("test-cron-secret");

    expect((await (await GET(request)).json()).ok).toBe(false);
    const replay = await (await GET(request)).json();
    expect(replay.errors).toContain("alt_onboard_test: J3 delivery requires reconciliation");
    expect(mockSendOnboardingJ3Email).toHaveBeenCalledTimes(1);
  });

  it("records a rejected J3 email as a failed job", async () => {
    const createdAt = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);
    mockSendOnboardingJ3Email.mockResolvedValue(false);

    const res = await GET(makeRequest("test-cron-secret"));
    const body = await res.json();

    expect(body.ok).toBe(false);
    expect(body.j3Sent).toBe(0);
    expect(body.errors).toContain("alt_onboard_test: J3 email was not accepted");
    expect(mockRedisCompareSet).not.toHaveBeenCalledWith(
      "keza:onboarding:alt_onboard_test:j3",
      expect.anything(),
      "sent",
      expect.anything(),
    );
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:onboarding"),
      expect.objectContaining({ status: "rejected" }),
      expect.anything(),
    );
  });

  it("clears only a definitively rejected J3 claim", async () => {
    const createdAt = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);
    mockSendOnboardingJ3Email.mockRejectedValue(new DefinitiveEmailRejectionError("validation_error", 422));

    const body = await (await GET(makeRequest("test-cron-secret"))).json();
    expect(body.ok).toBe(false);
    expect(mockRedisCompareDel).toHaveBeenCalledWith(
      "keza:onboarding:alt_onboard_test:j3", expect.stringMatching(/^pending:/),
    );
  });

  it("keeps an uncertain J7 claim for reconciliation", async () => {
    const createdAt = new Date(Date.now() - 168 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);
    mockSendOnboardingJ7Email.mockRejectedValue(new Error("timeout"));

    const body = await (await GET(makeRequest("test-cron-secret"))).json();
    expect(body.ok).toBe(false);
    expect(mockRedisCompareDel).not.toHaveBeenCalled();
  });

  it("does not reserve J3 delivery before price preparation finishes", async () => {
    const createdAt = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    mockGetAlertsByRoute.mockResolvedValue([{ ...BASE_ALERT, createdAt }]);
    mockFetchCalendarPrices.mockImplementation(async () => {
      expect(mockRedisSet).not.toHaveBeenCalledWith(
        "keza:onboarding:alt_onboard_test:j3",
        expect.stringMatching(/^pending:/),
        expect.anything(),
      );
      return [];
    });
    mockSendOnboardingJ3Email.mockResolvedValue(true);

    const response = await GET(makeRequest("test-cron-secret"));

    expect(response.status).toBe(200);
    expect(mockFetchCalendarPrices).toHaveBeenCalledTimes(2);
    expect(mockSendOnboardingJ3Email).toHaveBeenCalledTimes(1);
  });

  it("fails without sending if route discovery is unavailable", async () => {
    mockGetAllActiveRoutes.mockRejectedValue(new Error("source down"));

    const response = await GET(makeRequest("test-cron-secret"));

    expect(response.status).toBe(500);
    expect(mockSendOnboardingJ3Email).not.toHaveBeenCalled();
    expect(mockSendOnboardingJ7Email).not.toHaveBeenCalled();
  });

  it("fails without sending if alert lookup is unavailable", async () => {
    mockGetAlertsByRoute.mockRejectedValue(new Error("source down"));

    const response = await GET(makeRequest("test-cron-secret"));

    expect(response.status).toBe(500);
    expect(mockSendOnboardingJ3Email).not.toHaveBeenCalled();
    expect(mockSendOnboardingJ7Email).not.toHaveBeenCalled();
  });
});
