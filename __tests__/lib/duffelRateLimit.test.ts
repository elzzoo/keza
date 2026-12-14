// __tests__/lib/duffelRateLimit.test.ts
// Shared Duffel request budget (lib/duffelRateLimit.ts).

const store = new Map<string, unknown>();
const mockIncr = jest.fn(async (key: string) => {
  const value = ((store.get(key) as number | undefined) ?? 0) + 1;
  store.set(key, value);
  return value;
});

jest.mock("@/lib/redis", () => ({
  redis: {
    get: async (key: string) => store.get(key) ?? null,
    set: async (key: string, value: unknown) => { store.set(key, value); return "OK"; },
    incr: (key: string) => mockIncr(key),
    expire: async () => 1,
  },
}));

jest.mock("@/lib/config", () => ({ DUFFEL_RPM: 25 }));

import {
  acquireDuffelSlot,
  blockDuffelUntil,
  parseDuffelRateLimitReset,
  __testing,
} from "@/lib/duffelRateLimit";

function fakeClock(startMs: number) {
  let now = startMs;
  return {
    now: () => now,
    sleep: async (ms: number) => { now += ms; },
    advance: (ms: number) => { now += ms; },
  };
}

beforeEach(() => {
  store.clear();
  mockIncr.mockClear();
});

describe("acquireDuffelSlot", () => {
  it("grants 25 slots in one minute and refuses the 26th when the caller cannot wait", async () => {
    const clock = fakeClock(Date.UTC(2026, 11, 14, 4, 39, 10));
    for (let i = 0; i < 25; i++) {
      await expect(acquireDuffelSlot({ maxWaitMs: 0, ...clock })).resolves.toBe(true);
    }
    await expect(acquireDuffelSlot({ maxWaitMs: 0, ...clock })).resolves.toBe(false);
  });

  it("waits for the next minute when the caller may wait", async () => {
    const clock = fakeClock(Date.UTC(2026, 11, 14, 4, 39, 10));
    for (let i = 0; i < 25; i++) await acquireDuffelSlot({ ...clock });

    await expect(acquireDuffelSlot({ maxWaitMs: 65_000, ...clock })).resolves.toBe(true);
    expect(clock.now()).toBeGreaterThanOrEqual(Date.UTC(2026, 11, 14, 4, 40, 0));
  });

  it("gives a fresh budget in the next minute", async () => {
    const clock = fakeClock(Date.UTC(2026, 11, 14, 4, 39, 10));
    for (let i = 0; i < 26; i++) await acquireDuffelSlot({ ...clock });
    clock.advance(60_000);
    await expect(acquireDuffelSlot({ maxWaitMs: 0, ...clock })).resolves.toBe(true);
  });

  it("honours a block set after a 429", async () => {
    const clock = fakeClock(Date.UTC(2026, 11, 14, 4, 39, 45));
    await blockDuffelUntil(Date.UTC(2026, 11, 14, 4, 40, 0), clock.now());

    await expect(acquireDuffelSlot({ maxWaitMs: 0, ...clock })).resolves.toBe(false);
    expect(mockIncr).not.toHaveBeenCalled();

    await expect(acquireDuffelSlot({ maxWaitMs: 30_000, ...clock })).resolves.toBe(true);
    expect(clock.now()).toBeGreaterThanOrEqual(Date.UTC(2026, 11, 14, 4, 40, 0));
  });

  it("fails open when Redis is unavailable (safe wrapper returns 0)", async () => {
    mockIncr.mockResolvedValueOnce(0);
    await expect(acquireDuffelSlot({ maxWaitMs: 0 })).resolves.toBe(true);
  });

  it("fails open when the Redis client throws", async () => {
    mockIncr.mockRejectedValueOnce(new Error("redis down"));
    await expect(acquireDuffelSlot({ maxWaitMs: 0 })).resolves.toBe(true);
  });
});

describe("parseDuffelRateLimitReset", () => {
  const now = Date.UTC(2026, 11, 14, 4, 39, 45);

  it("reads Duffel's ratelimit-reset HTTP date", () => {
    const headers = new Headers({ "ratelimit-reset": "Mon, 14 Dec 2026 04:40:00 GMT" });
    expect(parseDuffelRateLimitReset(headers, now)).toBe(Date.UTC(2026, 11, 14, 4, 40, 0));
  });

  it("falls back to retry-after seconds", () => {
    const headers = new Headers({ "retry-after": "17" });
    expect(parseDuffelRateLimitReset(headers, now)).toBe(now + 17_000);
  });

  it("returns null when neither header is present", () => {
    expect(parseDuffelRateLimitReset(new Headers(), now)).toBeNull();
  });
});

describe("blockDuffelUntil", () => {
  it("defaults to one minute and caps long blocks at two minutes", async () => {
    const now = Date.UTC(2026, 11, 14, 4, 39, 45);
    expect(await blockDuffelUntil(null, now)).toBe(now + 60_000 + 250);
    expect(await blockDuffelUntil(now + 10 * 60_000, now)).toBe(now + 120_000 + 250);
    expect(store.get(__testing.BLOCKED_UNTIL_KEY)).toBe(now + 120_000 + 250);
  });
});
