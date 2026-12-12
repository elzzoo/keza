import { buildCostOptions } from "@/lib/costComparisonEngine";
import { programCanBook } from "@/lib/alliancePrograms";

describe("round-trip miles eligibility", () => {
  const base = { from: "CDG", to: "BKK", totalPrice: 1500, airlines: ["Air France"], stops: 0, cabin: "economy" as const, tripType: "roundtrip" as const, passengers: 1 };

  it("keeps only programs able to book both legs", () => {
    const oneAlliance = buildCostOptions(base, new Map());
    const mixed = buildCostOptions({ ...base, returnAirlines: ["Thai Airways"] }, new Map());
    expect(oneAlliance.milesOptions.length).toBeGreaterThan(0);
    for (const o of mixed.milesOptions) expect(programCanBook(o.program, ["Air France", "Thai Airways"])).toBe(true);
    expect(mixed.milesOptions.some((o) => o.program === "Flying Blue")).toBe(false);
  });

  it("judges programs known only globally, and known legs despite an unknown carrier", () => {
    expect(programCanBook("JetBlue TrueBlue", ["Air France", "Thai Airways"])).toBe(false);
    expect(programCanBook("Flying Blue", ["Air France", "Thai Airways", "Nowhere Air"])).toBe(false);
    expect(programCanBook("Flying Blue", ["Nowhere Air"])).toBe(true);
  });

  it("accepts listed bilateral partners and nothing else", () => {
    expect(programCanBook("Flying Blue", ["Air France", "Japan Airlines"])).toBe(true);
    expect(programCanBook("Flying Blue", ["Air France", "Thai Airways"])).toBe(false);
    expect(programCanBook("Etihad Guest", ["Air France"])).toBe(true);
    expect(programCanBook("Etihad Guest", ["Lufthansa"])).toBe(false);
    expect(programCanBook("Etihad Guest", ["Etihad Airways", "Lufthansa"])).toBe(false);
    expect(programCanBook("Emirates Skywards", ["UA"])).toBe(true);
  });
});
