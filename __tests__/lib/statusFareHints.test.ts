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
      { fare: { id: "ah-jeune" }, flightCount: 1 },
    ]);
  });

  it("does not suggest fares based on multi-airline results alone", () => {
    expect(getStatusFareHints([flight(["Air France", "Ethiopian Airlines"], 200)])).toEqual([]);
  });

  it("ignores estimated, synthetic, supplemental and invalid rows", () => {
    const results = [
      flight(["Air France"], 400, { priceConfidence: "ESTIMATED" }),
      flight(["Air France"], 400, { source: "SYNTHETIC" }),
      flight(["Air France"], 400, { isSupplemental: true }),
      flight(["Air France"], 400, { priceIsEstimate: true }),
      flight(["Air France"], 0),
      flight(["Air France"], Number.NaN),
    ];
    expect(getStatusFareHints(results)).toEqual([]);
  });

  it("counts confirmed flights and never computes an amount", () => {
    const hints = getStatusFareHints([flight(["Air France"], 600), flight(["Air France"], 500, { priceConfidence: "LOW" })]);
    expect(hints).toMatchObject([
      { fare: { id: "af-jeune" }, flightCount: 2 },
      { fare: { id: "af-etudiant" }, flightCount: 2 },
    ]);
    expect(hints[0]).not.toHaveProperty("estimatedSavingUsd");
  });

  it("ranks official fares first, then by published discount, and keeps four", () => {
    const results = [
      flight(["Ethiopian Airlines"], 1000),
      flight(["Air France"], 500),
      flight(["Kenya Airways"], 1000),
      flight(["Turkish Airlines"], 3000),
    ];
    expect(getStatusFareHints(results).map(({ fare }) => fare.id)).toEqual([
      "af-jeune", "et-student-club", "kq-kool-flyers", "tk-student",
    ]);
  });
});
