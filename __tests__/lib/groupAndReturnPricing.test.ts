// Two price-truth rules: a fare is carried per traveller, and a round trip
// without a priced return leg is never shown as a round-trip fare.
const mockDuffel = jest.fn();
const mockAmadeus = jest.fn();
const mockTp = jest.fn();
const mockCacheSet = jest.fn();

jest.mock("@/lib/redis", () => ({
  redis: {
    get: jest.fn(async () => null),
    set: (...args: unknown[]) => mockCacheSet(...args),
    setex: jest.fn(async () => "OK"),
    del: jest.fn(),
  },
}));
jest.mock("@/lib/duffelProvider", () => ({ fetchFromDuffel: (...a: unknown[]) => mockDuffel(...a) }));
jest.mock("@/lib/amadeusProvider", () => ({ fetchFromAmadeus: (...a: unknown[]) => mockAmadeus(...a) }));
jest.mock("@/lib/engine/travelpayouts", () => ({
  fetchFromTravelpayouts: (...a: unknown[]) => mockTp(...a),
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
jest.mock("@/lib/logger", () => ({ logError: jest.fn(), logWarn: jest.fn() }));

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
