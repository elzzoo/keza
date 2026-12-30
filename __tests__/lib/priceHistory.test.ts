// __tests__/lib/priceHistory.test.ts
import { getMonthlyPrices, getAllDestinationPriceHistories } from "@/lib/priceHistory";
import { DESTINATIONS } from "@/data/destinations";
import { REGIONAL_SEASONALITY } from "@/data/seasonality";

const CDG = DESTINATIONS.find((d) => d.iata === "CDG")!;

describe("getMonthlyPrices", () => {
  it("returns exactly 12 monthly prices", () => {
    const history = getMonthlyPrices(CDG);
    expect(history.monthlyPrices).toHaveLength(12);
  });

  it("each MonthlyPrice has required fields", () => {
    const history = getMonthlyPrices(CDG);
    history.monthlyPrices.forEach((mp, i) => {
      expect(mp.month).toBe(i);
      expect(typeof mp.monthLabel).toBe("string");
      expect(mp.monthLabel.length).toBeGreaterThan(0);
      expect(typeof mp.price).toBe("number");
      expect(typeof mp.cpm).toBe("number");
      expect(["USE_MILES", "NEUTRAL", "USE_CASH"]).toContain(mp.recommendation);
    });
  });

  it("price for CDG January is the estimate times the regional season, with no noise", () => {
    const history = getMonthlyPrices(CDG);
    expect(history.monthlyPrices[0].price).toBe(Math.round(CDG.cashEstimateUsd * REGIONAL_SEASONALITY["europe"][0]));
  });

  it("is deterministic — same destination always yields the same curve", () => {
    const a = getMonthlyPrices(CDG);
    const b = getMonthlyPrices(CDG);
    expect(a.monthlyPrices.map((m) => m.price)).toEqual(b.monthlyPrices.map((m) => m.price));
  });

  it("destinations in one region share the season, so best months are not invented", () => {
    const other = DESTINATIONS.find((d) => d.region === CDG.region && d.iata !== CDG.iata)!;
    expect(getMonthlyPrices(other).bestMonths).toEqual(getMonthlyPrices(CDG).bestMonths);
  });

  it("bestMonths contains only months with price <= percentile 33", () => {
    const history = getMonthlyPrices(CDG);
    const prices = history.monthlyPrices.map((m) => m.price);
    const sorted = [...prices].sort((a, b) => a - b);
    const p33 = sorted[Math.floor(sorted.length * 0.33)];
    history.bestMonths.forEach((idx) => {
      expect(history.monthlyPrices[idx].price).toBeLessThanOrEqual(p33);
    });
  });

  it("worstMonths contains only months with price >= percentile 67", () => {
    const history = getMonthlyPrices(CDG);
    const prices = history.monthlyPrices.map((m) => m.price);
    const sorted = [...prices].sort((a, b) => a - b);
    const p67 = sorted[Math.floor(sorted.length * 0.67)];
    history.worstMonths.forEach((idx) => {
      expect(history.monthlyPrices[idx].price).toBeGreaterThanOrEqual(p67);
    });
  });

  it("iata matches the input destination", () => {
    const history = getMonthlyPrices(CDG);
    expect(history.iata).toBe("CDG");
  });
});

describe("getAllDestinationPriceHistories", () => {
  it("returns 42 entries (one per destination)", () => {
    const all = getAllDestinationPriceHistories();
    expect(all).toHaveLength(42);
  });

  it("each entry has a valid iata matching DESTINATIONS", () => {
    const all = getAllDestinationPriceHistories();
    const iatas = DESTINATIONS.map((d) => d.iata);
    all.forEach((h) => {
      expect(iatas).toContain(h.iata);
    });
  });
});
