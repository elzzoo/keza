import {
  formatOldestMilesReview,
  formatOldestMilesReviewShort,
  getOldestMilesReviewDate,
} from "@/lib/milesReview";

describe("miles review freshness helpers", () => {
  it("uses the oldest lastUpdated date from miles price records", () => {
    expect(getOldestMilesReviewDate()).toBe("2026-04-20");
  });

  it("formats the oldest review date for French and English UI", () => {
    expect(formatOldestMilesReview("fr")).toBe("avril 2026");
    expect(formatOldestMilesReview("en")).toBe("April 2026");
    expect(formatOldestMilesReviewShort("fr")).toMatch(/avr\. 2026/i);
    expect(formatOldestMilesReviewShort("en")).toBe("Apr 2026");
  });
});
