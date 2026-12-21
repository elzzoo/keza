// __tests__/api/cron-prewarm.test.ts
// Prewarm cron pacing: bounded concurrency and Duffel options.

const mockHasCronSecret = jest.fn();
const mockRateLimitResponse = jest.fn();
const mockSearchEngine = jest.fn();

jest.mock("@/lib/auth", () => ({ hasCronSecret: (...args: unknown[]) => mockHasCronSecret(...args) }));
jest.mock("@/lib/ratelimit", () => ({ rateLimitResponse: (...args: unknown[]) => mockRateLimitResponse(...args) }));
jest.mock("@/lib/engine", () => ({ searchEngine: (...args: unknown[]) => mockSearchEngine(...args) }));
jest.mock("@/lib/observedCron", () => ({
  observeDailyCron: (_path: string, handler: (req: Request) => unknown) => handler,
}));
jest.mock("@/lib/logger", () => ({ logError: jest.fn(), logWarn: jest.fn(), logInfo: jest.fn() }));

import { POST } from "@/app/api/cron/prewarm/route";
import { TOP_ROUTES } from "@/lib/prewarm";

const request = () => new Request("http://localhost/api/cron/prewarm", { method: "POST" });

beforeEach(() => {
  jest.clearAllMocks();
  mockHasCronSecret.mockReturnValue(true);
  mockRateLimitResponse.mockResolvedValue(null);
});

describe("prewarm cron", () => {
  it("never runs more than 2 searches at once", async () => {
    let inFlight = 0;
    let peak = 0;
    mockSearchEngine.mockImplementation(async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight--;
      return [];
    });

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(peak).toBeLessThanOrEqual(2);
    expect(body.total).toBe(TOP_ROUTES.length * 3);
    expect(body.completed).toBe(TOP_ROUTES.length * 3);
    expect(body.errors).toBe(0);
  });

  it("passes rate-limit-friendly Duffel options to the engine", async () => {
    mockSearchEngine.mockResolvedValue([]);

    await POST(request());

    const [, , , options] = mockSearchEngine.mock.calls[0];
    expect(options.duffel).toMatchObject({ timeoutMs: 8000, retryOnTimeout: false });
    expect(options.duffel.maxWaitMs).toBeGreaterThan(0);
    expect(options.duffel.maxWaitMs).toBeLessThanOrEqual(65_000);
  });

  it("counts searches served from cache", async () => {
    mockSearchEngine.mockImplementation(async (_p: unknown, _id: unknown, stats: { fromCache: boolean }) => {
      stats.fromCache = true;
      return [];
    });

    const body = await (await POST(request())).json();

    expect(body.cached).toBe(TOP_ROUTES.length * 3);
  });

  it("keeps going when one search fails", async () => {
    mockSearchEngine.mockRejectedValueOnce(new Error("boom")).mockResolvedValue([]);

    const body = await (await POST(request())).json();

    expect(body.errors).toBe(1);
    expect(body.completed).toBe(TOP_ROUTES.length * 3 - 1);
  });

  it("rejects requests without the cron secret", async () => {
    mockHasCronSecret.mockReturnValue(false);
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(mockSearchEngine).not.toHaveBeenCalled();
  });
});
