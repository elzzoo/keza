// __tests__/lib/duffelProvider.rateLimit.test.ts
// fetchFromDuffel and the shared Duffel request budget.

const mockAcquire = jest.fn();
const mockBlock = jest.fn();
const mockLogWarn = jest.fn();

jest.mock("@/lib/redis", () => ({
  redis: { get: jest.fn().mockResolvedValue(null), setex: jest.fn().mockResolvedValue("OK") },
}));
jest.mock("@/lib/logger", () => ({
  logError: jest.fn(),
  logWarn: (...args: unknown[]) => mockLogWarn(...args),
}));
jest.mock("@/lib/duffelRateLimit", () => {
  const actual = jest.requireActual("@/lib/duffelRateLimit");
  return {
    acquireDuffelSlot: (...args: unknown[]) => mockAcquire(...args),
    blockDuffelUntil: (...args: unknown[]) => mockBlock(...args),
    parseDuffelRateLimitReset: actual.parseDuffelRateLimitReset,
  };
});

import { fetchFromDuffel } from "@/lib/duffelProvider";

const emptyOffers = () => Response.json({ data: { offers: [] } }, { status: 200 });

beforeEach(() => {
  jest.clearAllMocks();
  process.env.DUFFEL_API_KEY = "duffel_test_local";
  global.fetch = jest.fn();
  mockAcquire.mockResolvedValue(true);
  mockBlock.mockImplementation(async (until: number | null) => until ?? Date.now() + 60_000);
});

afterEach(() => {
  delete process.env.DUFFEL_API_KEY;
});

describe("fetchFromDuffel rate limiting", () => {
  it("skips Duffel without calling it when no slot is free", async () => {
    mockAcquire.mockResolvedValue(false);

    await expect(fetchFromDuffel("BKK", "SYD", "2026-12-29")).resolves.toEqual([]);

    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockAcquire).toHaveBeenCalledWith({ maxWaitMs: 0 });
  });

  it("does not wait or retry after a 429 for a user search", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      new Response('{"errors":[{"type":"rate_limit_error"}]}', {
        status: 429,
        headers: { "ratelimit-limit": "60", "ratelimit-remaining": "0", "ratelimit-reset": new Date(Date.now() + 15_000).toUTCString() },
      })
    );

    await expect(fetchFromDuffel("BKK", "SYD", "2026-12-29")).resolves.toEqual([]);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(mockBlock).toHaveBeenCalledTimes(1);
    expect(mockLogWarn).toHaveBeenCalledWith(expect.stringContaining("limit=60 remaining=0"));
  });

  it("waits for the reset and retries once when the caller may wait", async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "0" } }))
      .mockResolvedValueOnce(emptyOffers());

    await expect(
      fetchFromDuffel("BKK", "SYD", "2026-12-29", "economy", 1, { maxWaitMs: 65_000 })
    ).resolves.toEqual([]);

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(mockAcquire).toHaveBeenCalledTimes(2);
  });

  it("retries a 429 only once", async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "0" } }))
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "0" } }));

    await expect(
      fetchFromDuffel("BKK", "SYD", "2026-12-29", "economy", 1, { maxWaitMs: 65_000 })
    ).resolves.toEqual([]);

    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("does not re-send after a timeout when retryOnTimeout is false", async () => {
    (global.fetch as jest.Mock).mockImplementation(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => {
            const err = new Error("aborted");
            err.name = "AbortError";
            reject(err);
          });
        })
    );

    await expect(
      fetchFromDuffel("CDG", "JFK", "2026-12-29", "economy", 1, { timeoutMs: 20, retryOnTimeout: false })
    ).resolves.toEqual([]);

    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("counts every attempt, including the re-send after a timeout", async () => {
    let calls = 0;
    (global.fetch as jest.Mock).mockImplementation(
      (_url: string, init: { signal: AbortSignal }) => {
        calls++;
        if (calls === 2) return Promise.resolve(emptyOffers());
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => {
            const err = new Error("aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      }
    );

    await fetchFromDuffel("CDG", "JFK", "2026-12-29", "economy", 1, { timeoutMs: 20 });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(mockAcquire).toHaveBeenCalledTimes(2);
  });

  it("pauses everyone when Duffel says the window is nearly spent", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      Response.json({ data: { offers: [] } }, {
        status: 200,
        headers: { "ratelimit-remaining": "1", "ratelimit-reset": new Date(Date.now() + 20_000).toUTCString() },
      })
    );

    await fetchFromDuffel("CDG", "JFK", "2026-12-29");

    expect(mockBlock).toHaveBeenCalledTimes(1);
  });
});
