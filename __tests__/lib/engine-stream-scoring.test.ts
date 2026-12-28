const mockRedisGet = jest.fn();
const mockRedisSet = jest.fn();
const mockFetchFromDuffel = jest.fn();
const mockFetchFromAmadeus = jest.fn();
const mockFetchFromTravelpayouts = jest.fn();
const mockFetchRoundTrip = jest.fn(async (..._args: unknown[]): Promise<unknown[]> => []);
const mockGetEffectivePrices = jest.fn();
const mockRecordObservation = jest.fn();
const mockScoreFlights = jest.fn();

jest.mock("@/lib/config", () => ({
  ENABLE_P5_2_SOFT_LAUNCH: true,
  P5_2_BASELINE_ONLY: false,
}));

jest.mock("@/lib/redis", () => ({
  redis: {
    get: (...args: unknown[]) => mockRedisGet(...args),
    set: (...args: unknown[]) => mockRedisSet(...args),
  },
}));

jest.mock("@/lib/duffelProvider", () => ({
  fetchFromDuffel: (...args: unknown[]) => mockFetchFromDuffel(...args),
}));

jest.mock("@/lib/amadeusProvider", () => ({
  fetchFromAmadeus: (...args: unknown[]) => mockFetchFromAmadeus(...args),
}));

jest.mock("@/lib/engine/travelpayouts", () => ({
  fetchFromTravelpayouts: (...args: unknown[]) => mockFetchFromTravelpayouts(...args),
  fetchRoundTripFromTravelpayouts: (...args: unknown[]) => mockFetchRoundTrip(...args),
  buildAviasalesUrl: jest.fn(() => "https://booking.example/search"),
}));

jest.mock("@/lib/promotions/engine", () => ({
  loadPromotions: jest.fn(async () => []),
  applyPromotions: jest.fn((flights) => flights),
}));

jest.mock("@/lib/costEngine", () => ({
  getEffectivePrices: (...args: unknown[]) => mockGetEffectivePrices(...args),
  buildCostOptions: jest.fn((flight) => ({
    cashCost: flight.totalPrice,
    milesCost: flight.totalPrice,
    savings: 0,
    recommendation: "USE_CASH",
    bestOption: null,
    milesOptions: [],
    explanation: "Use cash",
    displayMessage: "Cash wins",
    disclaimer: "",
  })),
}));

jest.mock("@/lib/autoCalibrate", () => ({
  recordObservation: (...args: unknown[]) => mockRecordObservation(...args),
}));

jest.mock("@/lib/scoring/scoringEngine", () => ({
  scoreFlights: (...args: unknown[]) => mockScoreFlights(...args),
}));

jest.mock("@/lib/logger", () => ({
  logError: jest.fn(),
  logWarn: jest.fn(),
}));

import { searchEngineStream } from "@/lib/engine/stream";

describe("searchEngineStream P5.2 scoring", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRedisGet.mockResolvedValue(null);
    mockRedisSet.mockResolvedValue("OK");
    mockFetchFromDuffel.mockResolvedValue([]);
    mockFetchFromAmadeus.mockResolvedValue([]);
    mockFetchFromTravelpayouts.mockResolvedValue([
      { from: "CDG", to: "JFK", price: 900, airlines: ["Low Score Air"], stops: 1 },
      { from: "CDG", to: "JFK", price: 1000, airlines: ["High Score Air"], stops: 0 },
    ]);
    mockGetEffectivePrices.mockResolvedValue(new Map());
    mockScoreFlights.mockImplementation(async (flights) =>
      flights.map((flight: { airlines: string[] }) => ({
        ...flight,
        scoringResult: {
          overallScore: flight.airlines.includes("High Score Air") ? 95 : 20,
          breakdown: { cabin: 0, accessibility: 0, price: 0, connections: 0, layover: 0, carrier: 0 },
          reasoning: "test score",
        },
      })),
    );
  });

  it("emits usable Duffel results while Amadeus is still pending", async () => {
    const duffel = { from: "CDG", to: "JFK", price: 900, airlines: ["Air France"], stops: 0 };
    const amadeus = { from: "CDG", to: "JFK", price: 950, airlines: ["Delta"], stops: 0 };
    mockFetchFromDuffel.mockResolvedValue([duffel]);
    let resolveAmadeus!: (flights: typeof amadeus[]) => void;
    mockFetchFromAmadeus.mockReturnValue(new Promise(resolve => { resolveAmadeus = resolve; }));
    const onPartial = jest.fn();
    const final = searchEngineStream({ from: "CDG", to: "JFK", date: "2030-10-01" }, onPartial);

    await new Promise(resolve => setImmediate(resolve));
    const firstBatch = onPartial.mock.calls[0]?.[0];
    resolveAmadeus([amadeus]);

    expect(await final).toEqual(expect.arrayContaining([
      expect.objectContaining({ airlines: ["Air France"] }),
      expect.objectContaining({ airlines: ["Delta"] }),
    ]));
    expect(firstBatch).toEqual(expect.arrayContaining([
      expect.objectContaining({ airlines: ["Air France"] }),
    ]));
  });

  it("returns both legs received by the deadline, without caching an unfinished search", async () => {
    jest.useFakeTimers();
    try {
      const outbound = { from: "CDG", to: "JFK", price: 900, airlines: ["Air France"], stops: 0 };
      const inbound = { from: "JFK", to: "CDG", price: 600, airlines: ["Air France"], stops: 0 };
      let resolveReturn!: (flights: typeof inbound[]) => void;
      mockFetchFromDuffel.mockResolvedValueOnce([outbound]).mockResolvedValueOnce([]);
      mockFetchFromAmadeus.mockReturnValue(new Promise(() => {}));
      mockFetchFromTravelpayouts.mockResolvedValueOnce([])
        .mockReturnValueOnce(new Promise(resolve => { resolveReturn = resolve; }));
      const onPartial = jest.fn();
      const deadline = Date.now() + 8000;
      const final = searchEngineStream({
        from: "CDG", to: "JFK", date: "2030-10-01", tripType: "roundtrip", returnDate: "2030-10-10",
      }, onPartial, undefined, deadline);
      await jest.advanceTimersByTimeAsync(100);

      expect(onPartial).not.toHaveBeenCalled();
      resolveReturn([inbound]);
      await jest.advanceTimersByTimeAsync(100);
      expect(onPartial).toHaveBeenCalledWith([
        expect.objectContaining({ totalPrice: 1500, tripType: "roundtrip" }),
      ]);

      await jest.advanceTimersByTimeAsync(8500);
      expect(await final).toEqual([
        expect.objectContaining({ totalPrice: 1500, tripType: "roundtrip" }),
      ]);
      expect(mockFetchFromTravelpayouts).toHaveBeenNthCalledWith(1, "CDG", "JFK", "2030-10-01", false, deadline);
      expect(mockFetchFromTravelpayouts).toHaveBeenNthCalledWith(2, "JFK", "CDG", "2030-10-10", false, deadline);
      expect(mockRedisSet).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("serves a usable cache entry without fetching enrichment inputs", async () => {
    const cached = {
      from: "CDG", to: "JFK", milesOptions: [], searchId: "cached",
      airlines: ["Air France"], outboundPriceEvidence: { source: "DUFFEL" },
    };
    mockRedisGet.mockResolvedValue([cached]);
    const results = await searchEngineStream({ from: "CDG", to: "JFK", date: "2030-10-01" }, jest.fn());

    expect(results[0]).toMatchObject({ airlines: ["Air France"], searchId: expect.any(String) });
    expect(results[0].searchId).not.toBe("cached");
    expect(mockGetEffectivePrices).not.toHaveBeenCalled();
    expect(mockFetchFromDuffel).not.toHaveBeenCalled();
  });

  it("applies P5.2 scoring and sorts final stream results when baseline mode is off", async () => {
    const results = await searchEngineStream(
      {
        from: "CDG",
        to: "JFK",
        date: "2026-10-01",
        cabin: "economy",
        passengers: 1,
        tripType: "oneway",
        stops: "any",
      },
      jest.fn(),
      "test-request",
    );

    expect(mockScoreFlights).toHaveBeenCalledWith(expect.any(Array), "", expect.any(Date));
    expect(results).toHaveLength(2);
    expect(results[0].airlines).toEqual(["High Score Air"]);
    expect(results[0].scoringResult?.overallScore).toBe(95);
    expect(results[1].scoringResult?.overallScore).toBe(20);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining("keza:"),
      expect.any(Array),
      expect.objectContaining({ ex: 3600, nx: true }),
    );
  });

  it("uses separate read and write cache keys for loyalty profiles", async () => {
    const params = {
      from: "CDG",
      to: "JFK",
      date: "2026-10-01",
      cabin: "economy" as const,
      passengers: 1,
      tripType: "oneway" as const,
      stops: "any" as const,
    };

    await searchEngineStream({ ...params, userPrograms: ["Flying Blue"] }, jest.fn());
    await searchEngineStream({ ...params, userPrograms: ["Avios"] }, jest.fn());

    const readKeys = mockRedisGet.mock.calls.map(([key]) => key);
    const writeKeys = mockRedisSet.mock.calls.map(([key]) => key);
    expect(readKeys).toHaveLength(2);
    expect(writeKeys).toHaveLength(2);
    expect(readKeys[0]).not.toBe(readKeys[1]);
    expect(writeKeys).toEqual(readKeys);
  });
});
