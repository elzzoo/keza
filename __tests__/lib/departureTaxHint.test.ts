import { getDepartureTaxHint } from "@/lib/departureTaxHint";

describe("getDepartureTaxHint", () => {
  it("returns the partial French estimate, with its source and verification date", () => {
    expect(getDepartureTaxHint("CDG", "JFK")).toEqual({
      country: "FR",
      name: "Taxe de solidarite sur les billets d'avion (TSBA)",
      amount: 40,
      currency: "EUR",
      confidence: "partial",
      sourceUrl: expect.stringContaining("lechotouristique.com"),
      verifiedAt: "2026-12-16",
      alternatives: [],
    });
  });

  it("keeps the lower long-haul amounts in their original currencies", () => {
    expect(getDepartureTaxHint(" lhr ", "hnd")).toMatchObject({
      country: "GB",
      amount: 106,
      currency: "GBP",
      confidence: "official",
      alternatives: [
        { country: "DE", amount: 59.43, currency: "EUR", confidence: "official" },
        { country: "FR", amount: 40, currency: "EUR", confidence: "partial" },
      ],
    });
  });

  it("returns the German estimate and only the lower French amount", () => {
    expect(getDepartureTaxHint("FRA", "JFK")).toMatchObject({
      country: "DE",
      amount: 59.43,
      currency: "EUR",
      confidence: "official",
      alternatives: [
        { country: "FR", amount: 40, currency: "EUR", confidence: "partial" },
      ],
    });
  });

  it.each([
    ["LHR", "JFK"], // About 5,540 km, below the 8,851 km threshold.
    ["LHR", "CDG"],
    ["FRA", "BOS"],
    ["CDG", "DSS"],
    ["DSS", "CDG"],
    ["ZZZ", "JFK"],
    ["CDG", "ZZZ"],
  ])("omits the estimate for %s–%s", (from, to) => {
    expect(getDepartureTaxHint(from, to)).toBeNull();
  });
});
