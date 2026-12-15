import { SPECIAL_FARES, getEligibleSpecialFares } from "@/data/specialFares";

describe("special fares dataset", () => {
  it("gives every fare a unique id, an https source and a verification date", () => {
    const ids = new Set<string>();
    for (const fare of SPECIAL_FARES) {
      expect(ids.has(fare.id)).toBe(false);
      ids.add(fare.id);
      expect(fare.sourceUrl).toMatch(/^https:\/\//);
      expect(fare.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(fare.conditions.length).toBeGreaterThan(0);
    }
  });

  it("never states a discount on a fare that is not officially confirmed without a condition note", () => {
    for (const fare of SPECIAL_FARES.filter((f) => f.confidence === "partial")) {
      expect(fare.conditions.length).toBeGreaterThan(0);
    }
  });
});

describe("getEligibleSpecialFares", () => {
  it("excludes student-only fares for a non-student", () => {
    const fares = getEligibleSpecialFares({ age: 22, isStudent: false });
    expect(fares.every((f) => !f.requiresEnrollment)).toBe(true);
    expect(fares.map((f) => f.id)).toContain("af-jeune");
  });

  it("respects age limits", () => {
    const ids = getEligibleSpecialFares({ age: 33, isStudent: true }).map((f) => f.id);
    expect(ids).not.toContain("ek-student");
    expect(ids).not.toContain("et-student-club");
    expect(ids).toContain("sn-student"); // no upper age limit
  });

  it("lists officially confirmed fares before partial ones", () => {
    const fares = getEligibleSpecialFares({ age: 22, isStudent: true });
    const firstPartial = fares.findIndex((f) => f.confidence === "partial");
    const lastOfficial = fares.map((f) => f.confidence).lastIndexOf("official");
    expect(firstPartial === -1 || lastOfficial < firstPartial).toBe(true);
  });
});
