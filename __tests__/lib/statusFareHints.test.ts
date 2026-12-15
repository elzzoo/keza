import type { FlightResult } from "@/lib/engine/types";
import { getStatusFareHints } from "@/lib/statusFareHints";

function flight(airlines: string[], price: number, overrides: Partial<FlightResult> = {}): FlightResult {
  return {
    from: "CDG", to: "DSS", airlines, price, tripType: "oneway", cabin: "economy", passengers: 1,
    cashCost: price, milesCost: 0, savings: 0, recommendation: "USE_CASH", bestOption: null,
    milesOptions: [], explanation: "", displayMessage: "", disclaimer: "", cabinPriceEstimated: false,
    searchId: "search-001", optimization: { type: "CASH" },
    ...overrides,
  };
}

describe("getStatusFareHints", () => {
  it("matches airline names regardless of case or accents", () => {
    expect(getStatusFareHints([flight(["AIR ALGÉRIE"], 350)])).toMatchObject([
      { fare: { id: "ah-jeune" }, cheapestPriceUsd: 350, estimatedSavingUsd: null, flightCount: 1 },
    ]);
  });

  it("does not suggest fares based on multi-airline results alone", () => {
    expect(getStatusFareHints([flight(["Air France", "Ethiopian Airlines"], 200)])).toEqual([]);
  });

  it("uses the cheapest valid single-airline outbound price per person", () => {
    const results = [
      flight(["Air France", "Delta Air Lines"], 200),
      flight(["Air France"], 600),
      flight(["Air France"], 500, { tripType: "roundtrip", returnPrice: 750, passengers: 3 }),
      flight(["Air France"], 0),
      flight(["Air France"], Number.NaN),
      flight(["Air France"], Number.POSITIVE_INFINITY),
    ];

    expect(getStatusFareHints(results)).toMatchObject([
      { fare: { id: "af-jeune" }, cheapestPriceUsd: 500, estimatedSavingUsd: 150, flightCount: 2 },
      { fare: { id: "af-etudiant" }, cheapestPriceUsd: 500, estimatedSavingUsd: null, flightCount: 2 },
    ]);
  });

  it("only returns matches with valid prices", () => {
    expect(getStatusFareHints([flight(["Air France"], 0), flight(["Delta Air Lines"], 500)])).toEqual([]);
  });

  it("ranks official fares before partial fares, then ranks by estimated savings and keeps four", () => {
    const results = [
      flight(["Ethiopian Airlines"], 1000),
      flight(["Air France"], 500),
      flight(["Kenya Airways"], 1000),
      flight(["Turkish Airlines"], 3000),
    ];

    expect(getStatusFareHints(results).map(({ fare }) => fare.id)).toEqual([
      "af-jeune", "et-student-club", "tk-student", "kq-kool-flyers",
    ]);
  });

  it("keeps an official fare without a published percentage ahead of partial estimates", () => {
    const results = [flight(["Turkish Airlines"], 1000), flight(["Brussels Airlines"], 500)];

    expect(getStatusFareHints(results)).toMatchObject([
      { fare: { id: "sn-student" }, estimatedSavingUsd: null },
      { fare: { id: "tk-student" }, estimatedSavingUsd: 150 },
    ]);
  });
});
