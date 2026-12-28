const mockRedisGet = jest.fn();
const mockRedisSet = jest.fn();
const mockFetchFromDuffel = jest.fn();
const mockFetchFromAmadeus = jest.fn();
const mockFetchFromTravelpayouts = jest.fn();
const mockFetchRoundTrip = jest.fn(async (..._args: unknown[]): Promise<unknown[]> => []);
const mockGetEffectivePrices = jest.fn();
const mockRecordObservation = jest.fn();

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
  buildCostOptions: jest.fn(() => ({
    cashCost: 2800,
    milesCost: 750,
    savings: 2050,
    recommendation: "USE_MILES",
    bestOption: {
      program: "ANA Mileage Club",
      milesRequired: 45000,
      taxes: 120,
      milesValue: 630,
      totalCost: 750,
      savings: 2050,
      recommendation: "USE_MILES",
      transferPartners: [],
    },
    milesOptions: [
      {
        program: "ANA Mileage Club",
        milesRequired: 45000,
        taxes: 120,
        milesValue: 630,
        totalCost: 750,
        savings: 2050,
        recommendation: "USE_MILES",
        transferPartners: [],
      },
    ],
    explanation: "Use miles",
    displayMessage: "Miles win",
    disclaimer: "",
  })),
}));

jest.mock("@/lib/autoCalibrate", () => ({
  recordObservation: (...args: unknown[]) => mockRecordObservation(...args),
}));

jest.mock("@/lib/logger", () => ({
  logError: jest.fn(),
  logWarn: jest.fn(),
}));

import { searchEngineStream } from "@/lib/engine/stream";

describe("searchEngineStream home carrier guarantee", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRedisGet.mockResolvedValue(null);
    mockRedisSet.mockResolvedValue("OK");
    mockFetchFromDuffel.mockResolvedValue([]);
    mockFetchFromAmadeus.mockResolvedValue([]);
    mockFetchFromTravelpayouts.mockResolvedValue([]);
    mockGetEffectivePrices.mockResolvedValue(new Map());
  });

  it("streams the first priceable batch at 6.15 s with a 1.5 s cache miss and 6 s pricing lookup", async () => {
    jest.useFakeTimers();
    const start = Date.now();
    const flight = { from: "DSS", to: "CDG", airlines: ["Air France"], price: 650, stops: 0 };
    mockRedisGet.mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve(null), 1500)));
    mockGetEffectivePrices.mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve(new Map()), 6000)));
    mockFetchFromDuffel.mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve([flight]), 300)));
    mockFetchFromAmadeus.mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve([
      { ...flight, airlines: ["Delta"], price: 700 },
    ]), 6200)));
    let firstBatchMs: number | undefined;
    const partial = jest.fn(() => { firstBatchMs = Date.now() - start; });
    const final = searchEngineStream({ from: "DSS", to: "CDG", date: "2099-10-01" }, partial);

    try {
      await jest.advanceTimersByTimeAsync(6150);
      expect(firstBatchMs).toBe(6150);
      expect(partial).toHaveBeenCalledWith([
        expect.objectContaining({ airlines: ["Air France"], source: "DUFFEL", totalPrice: 650 }),
      ]);
    } finally {
      await jest.advanceTimersByTimeAsync(2000);
      await final;
      jest.useRealTimers();
    }
    expect((await final).filter(result => !result.isSupplemental)).toEqual([
      expect.objectContaining({ source: "DUFFEL", totalPrice: 650 }),
      expect.objectContaining({ source: "AMADEUS", totalPrice: 700 }),
    ]);
  });

  it("injects guaranteed home-carrier programs even when every provider is empty", async () => {
    const partial = jest.fn();

    const results = await searchEngineStream(
      {
        from: "NRT",
        to: "LAX",
        date: "2026-10-01",
        cabin: "business",
        passengers: 1,
        tripType: "oneway",
        stops: "any",
      },
      partial,
      "test-request",
    );

    expect(partial).not.toHaveBeenCalled();
    expect(results.length).toBeGreaterThan(0);
    expect(results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          airlines: ["All Nippon Airways"],
          isSupplemental: true,
          priceConfidence: "ESTIMATED",
        }),
        expect.objectContaining({
          airlines: ["Japan Airlines"],
          isSupplemental: true,
          priceConfidence: "ESTIMATED",
        }),
      ]),
    );
    expect(results.flatMap((result) => (result.milesOptions ?? []).map((option) => option.program))).toContain("ANA Mileage Club");
  });
});
