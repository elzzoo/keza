import { nearbyAirports } from "@/lib/nearbyAirports";

describe("nearbyAirports", () => {
  it("returns the other airports of the same metro, never the airport itself", () => {
    expect(nearbyAirports("cdg")).toEqual(["ORY", "BVA"]);
    expect(nearbyAirports("LHR", 2)).toEqual(["LGW", "STN"]);
  });
  it("returns nothing for single-airport or unknown codes", () => {
    expect(nearbyAirports("DSS")).toEqual([]);
    expect(nearbyAirports("ZZZ")).toEqual([]);
  });
});
