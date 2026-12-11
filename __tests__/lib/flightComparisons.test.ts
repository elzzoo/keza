import { compareByFlight } from "@/lib/flightComparisons";
import type { FlightResult } from "@/lib/engine/types";

const o = (program: string, type: string, total: number, extra = {}) => ({ program, type, totalMilesCost: total, taxes: 100, ...extra }) as never;
const mk = (over: Partial<FlightResult>) =>
  ({ searchId: "s", cashCost: 900, airlines: ["Air France"], stops: 0, source: "DUFFEL", priceConfidence: "HIGH", milesOptions: [], ...over }) as unknown as FlightResult;

describe("compareByFlight", () => {
  it("pairs each flight's cash fare with the best miles option that can book that flight", () => {
    const res = compareByFlight([
      mk({ searchId: "af", cashCost: 900, milesOptions: [o("Flying Blue", "DIRECT", 700), o("Malaysia Airlines Enrich", "ALLIANCE", 300)] }),
      mk({ searchId: "ce", airlines: ["China Eastern"], cashCost: 700 }),
    ]);
    expect(res.map((r) => r.searchId)).toEqual(["ce", "af"]);
    expect(res[0].bestMiles).toBeUndefined();
    expect(res[1].bestMiles?.program).toBe("Flying Blue"); // Malaysia (Oneworld) cannot book Air France
    expect(res[1].deltaUsd).toBe(200);
  });
  it("ignores indicative flights, expired promos and marks purchases", () => {
    const res = compareByFlight([
      mk({ searchId: "syn", source: "SYNTHETIC" }),
      mk({ searchId: "af", milesOptions: [{ ...(o("Flying Blue", "TRANSFER", 100, { via: "Amex" }) as object), promoValidUntil: "2020-01-01" } as never, o("Flying Blue", "TRANSFER", 800, { via: "Achat Flying Blue" })] }),
    ]);
    expect(res).toHaveLength(1);
    expect(res[0].bestMiles).toMatchObject({ totalUsd: 800, purchase: true });
    expect(res[0].deltaUsd).toBe(100);
  });
});
