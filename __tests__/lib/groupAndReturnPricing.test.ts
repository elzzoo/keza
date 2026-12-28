// Two price-truth rules: a fare is carried per traveller, and a round trip
// without a priced return leg is never shown as a round-trip fare.
const mockDuffel = jest.fn();
const mockAmadeus = jest.fn();
const mockTp = jest.fn();
const mockCacheSet = jest.fn();
const mockCacheGet = jest.fn();

jest.mock("@/lib/redis", () => ({
  redis: {
    get: (...args: unknown[]) => mockCacheGet(...args),
    set: (...args: unknown[]) => mockCacheSet(...args),
    setex: jest.fn(async () => "OK"),
    del: jest.fn(),
  },
}));
jest.mock("@/lib/duffelProvider", () => ({ fetchFromDuffel: (...a: unknown[]) => mockDuffel(...a) }));
jest.mock("@/lib/amadeusProvider", () => ({ fetchFromAmadeus: (...a: unknown[]) => mockAmadeus(...a) }));
jest.mock("@/lib/engine/travelpayouts", () => ({
  fetchFromTravelpayouts: (...a: unknown[]) => mockTp(...a),
  fetchRoundTripFromTravelpayouts: jest.fn(async () => []),
  buildAviasalesUrl: jest.fn(() => "https://booking.example/search"),
}));
jest.mock("@/lib/promotions/engine", () => ({
  loadPromotions: jest.fn(async () => []),
  applyPromotions: jest.fn((flights) => flights),
}));
jest.mock("@/lib/costEngine", () => ({
  ...jest.requireActual("@/lib/costEngine"),
  getEffectivePrices: jest.fn(async () => new Map()),
}));
jest.mock("@/lib/autoCalibrate", () => ({ recordObservation: jest.fn() }));
jest.mock("@/lib/logger", () => ({ logError: jest.fn(), logWarn: jest.fn(), logInfo: jest.fn() }));

import { searchCacheTtl } from "@/lib/engine/searchCache";
import { searchEngine } from "@/lib/engine";
import { searchEngineStream } from "@/lib/engine/stream";

// Far from any route that has synthetic supplements.
const offer = { from: "AAA", to: "BBB", price: 400, airlines: ["Air France"], stops: 0, source: "DUFFEL", priceConfidence: "HIGH", cabinResolved: true };
const trip = { from: "AAA", to: "BBB", date: "2030-03-10", returnDate: "2030-03-17", tripType: "roundtrip" as const };

beforeEach(() => {
  jest.clearAllMocks();
  mockDuffel.mockResolvedValue([]);
  mockAmadeus.mockResolvedValue([]);
  mockTp.mockResolvedValue([]);
  mockCacheSet.mockResolvedValue("OK");
  mockCacheGet.mockResolvedValue(null);
});

const outboundOnly = () => mockDuffel.mockImplementation(async (from: string) => (from === "AAA" ? [offer] : []));

describe.each([
  ["classic", (p: typeof trip) => searchEngine(p)],
  ["stream", (p: typeof trip) => searchEngineStream(p, () => {})],
])("%s engine: round trip without a return leg", (_name, run) => {
  it("shows no fare rather than the one-way price", async () => {
    outboundOnly();
    const results = await run(trip);
    expect(results.filter(r => r.source === "DUFFEL")).toEqual([]);
  });

  it("does not cache that empty answer", async () => {
    outboundOnly();
    await run(trip);
    expect(mockCacheSet.mock.calls.filter(c => String(c[0]).includes("AAA"))).toEqual([]);
  });

  it("adds both legs when the return exists", async () => {
    mockDuffel.mockImplementation(async (from: string) => [from === "AAA" ? offer : { ...offer, from: "BBB", to: "AAA", price: 300 }]);
    const results = await run(trip);
    expect(results.find(r => r.source === "DUFFEL")?.totalPrice).toBe(700);
  });
});

describe.each([
  ["classic", searchEngine],
  ["stream", (params: Parameters<typeof searchEngine>[0]) => searchEngineStream(params, jest.fn())],
])("%s engine regression checks", (_name, run) => {
  const { returnDate: _returnDate, tripType: _tripType, ...oneway } = trip;

  it.each(["economy", "business"] as const)("uses the weaker leg for %s round-trip price evidence", async (cabin) => {
    outboundOnly();
    mockTp.mockImplementation(async (from: string) =>
      from === "BBB" ? [{ from, to: "AAA", airlines: ["Air France"], price: 200, stops: 0 }] : []);
    const [result] = await run({ ...trip, cabin });
    expect(result.totalPrice).toBe(cabin === "economy" ? 600 : 1200);
    expect(result.priceConfidence).toBe(cabin === "economy" ? "LOW" : "ESTIMATED");
    expect(result).toMatchObject({
      outboundPriceEvidence: { source: "DUFFEL", confidence: "HIGH" },
      returnPriceEvidence: { source: "TP", confidence: cabin === "economy" ? "LOW" : "ESTIMATED" },
      // A cached fare is labelled as such; only an estimated fare withholds the verdict.
      recommendation: cabin === "business" ? "IF_HAVE_MILES" : expect.any(String),
    });
    if (cabin === "business") {
      expect(result).toMatchObject({ priceIsEstimate: true, cabinPriceEstimated: true });
    }
  });

  it("calls providers again after an empty result, including one already in cache", async () => {
    await run(oneway);
    expect(mockCacheSet).not.toHaveBeenCalled();
    mockCacheGet.mockResolvedValueOnce([]);
    mockDuffel.mockResolvedValue([offer]);
    expect(await run(oneway)).toEqual(expect.arrayContaining([expect.objectContaining({ cashCost: 400 })]));
    expect(mockDuffel).toHaveBeenCalledTimes(2);
  });

  it("reuses a valid cache hit up to the bonus deadline, then recomputes the comparison", async () => {
    mockDuffel.mockResolvedValue([offer]);
    const [current] = await run(oneway);
    const deadline = "2029-12-14";
    const staleComparison = {
      ...current,
      cashCost: 999,
      bestOption: { ...current.milesOptions[0], type: "TRANSFER" as const, promoValidUntil: deadline },
    };
    mockCacheGet.mockImplementation(async (key: string) => key.includes("AAA:BBB") ? [staleComparison] : null);

    const beforeExpiry = Date.parse(`${deadline}T23:45:00Z`);
    const clock = jest.spyOn(Date, "now").mockReturnValue(beforeExpiry);
    try {
      expect(searchCacheTtl([staleComparison])).toBe(900);
      expect(await run(oneway)).toEqual(expect.arrayContaining([expect.objectContaining({ cashCost: 999 })]));
      expect(mockDuffel).toHaveBeenCalledTimes(1);

      clock.mockReturnValue(Date.parse("2029-12-15T00:00:00Z"));
      expect(searchCacheTtl([staleComparison])).toBe(0);
      expect(await run(oneway)).toEqual(expect.arrayContaining([expect.objectContaining({ cashCost: 400 })]));
      expect(mockDuffel).toHaveBeenCalledTimes(2);
    } finally {
      clock.mockRestore();
    }
  });

  it("ignores a legacy comparison without leg evidence", async () => {
    mockCacheGet.mockImplementation(async (key: string) => key.includes("AAA:BBB") ? [{
      ...offer, cashCost: 999, milesOptions: [],
    }] : null);
    mockDuffel.mockResolvedValue([offer]);
    expect(await run(oneway)).toEqual(expect.arrayContaining([expect.objectContaining({ cashCost: 400 })]));
  });
});
