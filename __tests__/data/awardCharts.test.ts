// __tests__/data/awardCharts.test.ts
import { getMilesRequired } from "@/data/awardCharts";

describe("getMilesRequired", () => {
  it("returns Flying Blue economy AFRICA_WEST→EUROPE 1 pax oneway", () => {
    const result = getMilesRequired("Flying Blue", "AFRICA_WEST", "EUROPE", "economy", "oneway", 1);
    expect(result.miles).toBe(20_000);
    expect(result.source).toBe("REAL");
  });

  it("returns Flying Blue business AFRICA_WEST→EUROPE 2 pax roundtrip", () => {
    const result = getMilesRequired("Flying Blue", "AFRICA_WEST", "EUROPE", "business", "roundtrip", 2);
    // 62,000 × 2 pax × 2 (roundtrip) = 248,000
    expect(result.miles).toBe(248_000);
    expect(result.source).toBe("REAL");
  });

  it("returns Turkish economy AFRICA_WEST→EUROPE 1 pax oneway", () => {
    // Official Turkish chart 2025-2026: Zone 6 (West Africa) → Zone 2 (Europe) = 25,000 economy one-way
    const result = getMilesRequired("Turkish Miles&Smiles", "AFRICA_WEST", "EUROPE", "economy", "oneway", 1);
    expect(result.miles).toBe(25_000);
    expect(result.source).toBe("REAL");
  });

  it("returns Turkish economy AFRICA_WEST→EUROPE roundtrip = 50,000", () => {
    const result = getMilesRequired("Turkish Miles&Smiles", "AFRICA_WEST", "EUROPE", "economy", "roundtrip", 1);
    expect(result.miles).toBe(50_000);
    expect(result.source).toBe("REAL");
  });

  it("uses ESTIMATE source for unknown program", () => {
    const result = getMilesRequired("Unknown Program", "AFRICA_WEST", "EUROPE", "economy", "oneway", 1);
    expect(result.source).toBe("ESTIMATE");
    expect(result.miles).toBeGreaterThan(0);
  });

  it("uses ESTIMATE for uncovered zone pair", () => {
    const result = getMilesRequired("Flying Blue", "SOUTH_AMERICA", "ASIA", "economy", "oneway", 1);
    expect(result.source).toBe("ESTIMATE");
  });

  // ── Cabin isolation — fallback programs must scale with cabin ─────────────
  // Use Thai Royal Orchid Plus — no static chart, always falls back to ESTIMATE.
  it("ESTIMATE program: business miles > economy miles (no cabin leak)", () => {
    const eco = getMilesRequired("Thai Royal Orchid Plus", "AFRICA_WEST", "EUROPE", "economy",  "oneway", 1);
    const biz = getMilesRequired("Thai Royal Orchid Plus", "AFRICA_WEST", "EUROPE", "business", "oneway", 1);
    expect(eco.source).toBe("ESTIMATE");
    expect(biz.source).toBe("ESTIMATE");
    // Business should be ~2.5× economy, must be at least 2×
    expect(biz.miles).toBeGreaterThanOrEqual(eco.miles * 2);
  });

  it("ESTIMATE program: first miles > business miles", () => {
    const biz   = getMilesRequired("Thai Royal Orchid Plus", "AFRICA_WEST", "NORTH_AMERICA", "business", "oneway", 1);
    const first = getMilesRequired("Thai Royal Orchid Plus", "AFRICA_WEST", "NORTH_AMERICA", "first",    "oneway", 1);
    expect(first.miles).toBeGreaterThan(biz.miles);
  });

  it("ESTIMATE program: premium miles between economy and business", () => {
    const eco     = getMilesRequired("Thai Royal Orchid Plus", "AFRICA_SOUTH", "EUROPE", "economy",  "oneway", 1);
    const premium = getMilesRequired("Thai Royal Orchid Plus", "AFRICA_SOUTH", "EUROPE", "premium",  "oneway", 1);
    const biz     = getMilesRequired("Thai Royal Orchid Plus", "AFRICA_SOUTH", "EUROPE", "business", "oneway", 1);
    expect(premium.miles).toBeGreaterThan(eco.miles);
    expect(premium.miles).toBeLessThan(biz.miles);
  });

  it("returns premium value from chart", () => {
    const premium = getMilesRequired("Flying Blue", "AFRICA_WEST", "EUROPE", "premium", "oneway", 1);
    expect(premium.miles).toBe(32_000);
    expect(premium.source).toBe("REAL");
  });
});

it("keeps first-class extrapolations distinct from recorded business awards", () => {
  const business = getMilesRequired("Flying Blue", "EUROPE", "NORTH_AMERICA", "business", "oneway", 1);
  expect(business.source).toBe("REAL");
  expect(getMilesRequired("Flying Blue", "EUROPE", "NORTH_AMERICA", "first", "oneway", 1))
    .toEqual({ miles: Math.round(business.miles * 1.5), source: "ESTIMATE" });
});
