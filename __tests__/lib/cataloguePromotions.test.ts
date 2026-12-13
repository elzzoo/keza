import { enrich } from "@/lib/engine/enrich";
import { applyPromotions, type NormalizedFlight } from "@/lib/promotions/engine";

it("carries matching catalogue promotions separately from the provider fare", () => {
  const flight: NormalizedFlight = {
    from: "CDG", to: "JFK", airlines: ["Air France"], price: 800,
    source: "AMADEUS", priceConfidence: "HIGH", cabinResolved: true,
  };
  const first = { airline: "Air France", discount: 0.2, routes: ["CDG-JFK"] };
  const second = { airline: "Air France", discount: 0.1 };
  const [annotated] = applyPromotions([flight], [
    first, second,
    { ...first, validUntil: "2000-01-01" },
    { ...first, routes: ["CDG-NRT"] },
  ]);
  const result = enrich(annotated, "economy", 1, [], "oneway", new Map());
  expect(result).toMatchObject({
    price: 800, cashCost: 800, priceConfidence: "HIGH",
    cashPromotions: [first, second],
  });
});
