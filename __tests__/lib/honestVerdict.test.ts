import { computeHonestVerdict, type VerdictInput } from "@/lib/honestVerdict";

const now = new Date("2026-12-09T10:00:00Z");
const base: VerdictInput = {
  cashTotal: 2000,
  milesTotalCost: 1200,
  milesProgram: "Qatar Privilege Club",
  cashEvidence: "VERIFIED",
  milesEvidence: "ESTIMATED",
  availability: "UNKNOWN",
  now,
};

describe("computeHonestVerdict", () => {
  it("never says book/buy without a confirmed seat", () => {
    const v = computeHonestVerdict(base);
    expect(v.kind).toBe("VERIFY_FIRST");
    expect(v.toVerify.some((x) => x.code === "AWARD_SEAT")).toBe(true);
  });

  it("a promo deadline does not unlock buying", () => {
    const v = computeHonestVerdict({ ...base, promoValidUntil: "2026-12-14" });
    expect(v.kind).toBe("VERIFY_FIRST");
    expect(v.deadline).toBe("2026-12-14");
  });

  it("ignores an expired promo", () => {
    expect(computeHonestVerdict({ ...base, promoValidUntil: "2026-12-01" }).deadline).toBeUndefined();
  });

  it("books with miles when a fresh seat is confirmed", () => {
    const v = computeHonestVerdict({ ...base, availability: "VERIFIED", availabilityCheckedAt: "2026-12-09T08:00:00Z" });
    expect(v.kind).toBe("BOOK_WITH_MILES");
    expect(v.savingsUsd).toBe(800);
  });

  it("treats a stale seat confirmation as unconfirmed", () => {
    const v = computeHonestVerdict({ ...base, availability: "VERIFIED", availabilityCheckedAt: "2026-12-01T08:00:00Z" });
    expect(v.kind).toBe("BUY_MILES_IF_AVAILABLE");
  });

  it("pays cash when miles are not cheaper", () => {
    expect(computeHonestVerdict({ ...base, milesTotalCost: 2500 }).kind).toBe("PAY_CASH");
    expect(computeHonestVerdict({ ...base, milesTotalCost: undefined }).kind).toBe("PAY_CASH");
  });
});

describe("computeHonestVerdict: Codex review hardening", () => {
  it("rejects a seat check dated in the future", () => {
    const v = computeHonestVerdict({ ...base, availability: "VERIFIED", availabilityCheckedAt: "2026-12-20T00:00:00Z" });
    expect(v.kind).toBe("BUY_MILES_IF_AVAILABLE");
  });

  it("needs seats for the whole group", () => {
    const seen = { ...base, availability: "VERIFIED" as const, availabilityCheckedAt: "2026-12-09T08:00:00Z", travellers: 4 };
    expect(computeHonestVerdict({ ...seen, seatsAvailable: 1 }).kind).toBe("BUY_MILES_IF_AVAILABLE");
    expect(computeHonestVerdict({ ...seen, seatsAvailable: 4 }).kind).toBe("BOOK_WITH_MILES");
  });
});
