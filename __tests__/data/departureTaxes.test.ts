import { DEPARTURE_TAXES, getDepartureTax } from "@/data/departureTaxes";

describe("departure taxes", () => {
  it("has a source, a date and a positive long-haul amount for every country", () => {
    for (const tax of DEPARTURE_TAXES) {
      expect(tax.sourceUrl).toMatch(/^https:\/\//);
      expect(tax.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(tax.longHaulEconomy).toBeGreaterThan(0);
    }
  });

  it("looks a country up case-insensitively", () => {
    expect(getDepartureTax("gb")?.currency).toBe("GBP");
    expect(getDepartureTax("XX")).toBeUndefined();
  });

  it("does not claim official confidence for amounts read from press sources", () => {
    expect(getDepartureTax("FR")?.confidence).toBe("partial");
  });
});
