import { buildPaymentPaths } from "@/lib/paymentPaths";
import type { FlightResult } from "@/lib/engine/types";

const mk = (over: Partial<FlightResult>): FlightResult =>
  ({
    from: "CDG", to: "BKK", price: 500, airlines: ["TG"], stops: 0, tripType: "roundtrip",
    cabin: "economy", passengers: 2, cashCost: 2000, milesCost: 0, savings: 0,
    recommendation: "USE_CASH", bestOption: null, milesOptions: [], explanation: "", displayMessage: "",
    disclaimer: "", cabinPriceEstimated: false, searchId: "s", source: "DUFFEL", priceConfidence: "HIGH",
    ...over,
  }) as unknown as FlightResult;

const opt = (type: string, program: string, total: number, extra = {}) =>
  ({ type, program, totalMilesCost: total, taxes: 100, ...extra }) as never;

describe("buildPaymentPaths", () => {
  it("returns nothing without sourced results", () => {
    expect(buildPaymentPaths([mk({ source: "SYNTHETIC" })])).toEqual({ paths: [], verdict: null });
  });

  it("ranks cash and miles paths cheapest first and never recommends buying without a seat", () => {
    const r = mk({
      airlines: ["AF"], // Flying Blue can only book SkyTeam metal
      milesOptions: [opt("TRANSFER", "Avios", 1200, { via: "Amex MR" }), opt("DIRECT", "Flying Blue", 1500)],
    });
    const v = buildPaymentPaths([r], new Date("2026-12-09T00:00:00Z"));
    expect(v.paths.map((p) => p.totalUsd)).toEqual([1200, 1500, 2000]);
    expect(v.paths[0].label).toBe("Avios (Amex MR)");
    expect(v.verdict?.kind).toBe("VERIFY_FIRST");
  });

  it("marks Duffel live cash as verified and cached cash as estimated", () => {
    expect(buildPaymentPaths([mk({})]).paths[0].evidence).toBe("VERIFIED");
    expect(buildPaymentPaths([mk({ priceConfidence: "LOW", source: "TP" })]).paths[0].evidence).toBe("ESTIMATED");
  });

  it("pays cash when miles are not cheaper", () => {
    const v = buildPaymentPaths([mk({ milesOptions: [opt("DIRECT", "X", 2600)] })]);
    expect(v.verdict?.kind).toBe("PAY_CASH");
  });
});

describe("buildPaymentPaths: expired promo", () => {
  it("drops miles options built on an expired bonus", () => {
    const r = mk({ milesOptions: [opt("TRANSFER", "Avios", 900, { promoValidUntil: "2026-12-01" }), opt("DIRECT", "FB", 1500)] });
    const v = buildPaymentPaths([r], new Date("2026-12-09T00:00:00Z"));
    expect(v.paths.map((p) => p.totalUsd)).toEqual([1500, 2000]);
  });
});

describe("buildPaymentPaths: user-attested seat", () => {
  const r = mk({ milesOptions: [opt("TRANSFER", "Avios", 1200)] });
  const now = new Date("2026-12-09T10:00:00Z");
  it("books with miles only when the seat covers the group and is fresh", () => {
    const ok = buildPaymentPaths([r], now, () => ({ seenAt: "2026-12-09T08:00:00Z", seats: 2 }));
    expect(ok.verdict?.kind).toBe("BOOK_WITH_MILES");
    const few = buildPaymentPaths([r], now, () => ({ seenAt: "2026-12-09T08:00:00Z", seats: 1 }));
    expect(few.verdict?.kind).toBe("BUY_MILES_IF_AVAILABLE");
    const stale = buildPaymentPaths([r], now, () => ({ seenAt: "2026-12-01T08:00:00Z", seats: 2 }));
    expect(stale.verdict?.kind).toBe("BUY_MILES_IF_AVAILABLE");
  });
});

describe("buildPaymentPaths: purchase vs transfer", () => {
  it("keeps bought miles and transferred points as separate paths", () => {
    const r = mk({ milesOptions: [opt("TRANSFER", "Avios", 1300, { via: "Amex MR" }), opt("TRANSFER", "Avios", 1400, { via: "Achat Avios" })] });
    const kinds = buildPaymentPaths([r]).paths.map((p) => p.kind);
    expect(kinds).toEqual(["MILES_TRANSFER", "MILES_PURCHASE", "CASH"]);
  });
});

describe("buildPaymentPaths: user budget adjustments", () => {
  it("adds bag extras to the cash path and the card fee only to purchased miles", () => {
    const r = mk({ milesOptions: [opt("TRANSFER", "Avios", 1300, { via: "Amex MR" }), opt("TRANSFER", "Avios", 1000, { via: "Achat Avios" })] });
    const plain = buildPaymentPaths([r]).paths;
    const adj = buildPaymentPaths([r], new Date(), undefined, { cashExtrasUsd: 100, purchaseFeePct: 5 }).paths;
    const get = (ps: typeof plain, k: string) => ps.find((p) => p.kind === k)!.totalUsd;
    expect(get(adj, "CASH")).toBe(get(plain, "CASH") + 100);
    // fee applies to the miles part only: (1000 - 100 taxes) * 5%
    expect(get(adj, "MILES_PURCHASE")).toBeCloseTo(get(plain, "MILES_PURCHASE") + 45);
    expect(get(adj, "MILES_TRANSFER")).toBe(get(plain, "MILES_TRANSFER"));
  });
});

describe("buildPaymentPaths: eligibility and noise", () => {
  it("drops programs that cannot book the flight's carriers and absurd-priced paths", () => {
    const r = mk({
      airlines: ["China Eastern"],
      cashCost: 700,
      milesOptions: [
        opt("ALLIANCE", "Delta SkyMiles", 900),
        opt("ALLIANCE", "Malaysia Airlines Enrich", 820),
        opt("DIRECT", "Iberia Avios Plus", 1128),
        opt("TRANSFER", "Delta SkyMiles", 2442, { via: "Marriott Bonvoy" }),
      ],
    });
    const labels = buildPaymentPaths([r]).paths.map((p) => p.label);
    expect(labels).toContain("Delta SkyMiles");
    expect(labels.some((l) => l.includes("Malaysia") || l.includes("Iberia") || l.includes("Marriott"))).toBe(false);
  });
});

describe("programCanBook edge cases", () => {
  it("keeps independent-carrier partners, rejects a mixed-alliance round trip, knows the Swiss alias", async () => {
    const { programCanBook } = await import("@/lib/alliancePrograms");
    expect(programCanBook("Emirates Skywards", ["flydubai"])).toBe(true);
    expect(programCanBook("Flying Blue", ["Air France", "Lufthansa"])).toBe(false);
    expect(programCanBook("Flying Blue", ["Air France", "KLM"])).toBe(true);
    expect(programCanBook("Swiss Miles", ["Swiss"])).toBe(true);
  });
});

describe("buildPaymentPaths: same-flight cash", () => {
  it("attaches the cash fare of the flight each miles path is priced on", () => {
    const a = mk({ searchId: "a", airlines: ["Air France"], cashCost: 900, milesOptions: [opt("DIRECT", "Flying Blue", 600)] });
    const b = mk({ searchId: "b", airlines: ["China Eastern"], cashCost: 700 });
    const miles = buildPaymentPaths([a, b]).paths.find((p) => p.kind === "MILES_DIRECT")!;
    expect(miles.sameFlightCashUsd).toBe(900);
  });
});

it("keeps an unsourced purchase out of the verdict even when it undercuts the transfer", () => {
  const r = mk({ milesOptions: [
    opt("TRANSFER", "Avios", 1300, { via: "Amex MR" }),
    opt("TRANSFER", "Avios", 500, { via: "Achat Avios" }),
  ] });
  const view = buildPaymentPaths([r]);
  expect(view.verdict?.savingsUsd).toBe(700);
  expect(view.bestMilesProgram).toBe("Avios (Amex MR)");
});
