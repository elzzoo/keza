import { iataToAirline } from "@/lib/iataAirlines";
import { buildCostOptions } from "@/lib/costEngine";

it.each(["U2", "EC", "DY", "6E", "AK"])("keeps fares of carrier %s", (code) => {
  expect(iataToAirline(code)).not.toBeNull();
});

it("offers no award ticket on a carrier with no bookable programme", () => {
  const result = buildCostOptions({
    from: "CDG", to: "RAK", totalPrice: 60, airlines: ["easyJet"], stops: 0,
    cabin: "economy", tripType: "oneway", passengers: 1,
  }, new Map());
  expect(result.milesOptions.map((o) => `${o.type}:${o.program}`)).toEqual([]);
});
