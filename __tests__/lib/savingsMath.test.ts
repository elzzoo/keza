import { flexBreakEven, payerComparison, positioningNet } from "@/lib/savingsMath";

describe("positioningNet", () => {
  it("adds every extra cost of the separate tickets", () => {
    expect(positioningNet({ direct: 700, other: 500, transport: 60, night: 70, bags: 40 }))
      .toEqual({ total: 670, saving: 30 });
  });
  it("returns a negative saving when the detour costs more", () => {
    expect(positioningNet({ direct: 500, other: 480, transport: 60, night: 0, bags: 0 }).saving).toBe(-40);
  });
});

describe("flexBreakEven", () => {
  it("gives the probability of change above which the flexible fare pays off", () => {
    expect(flexBreakEven({ basic: 400, flex: 460, changeFee: 150 })).toEqual({ kind: "threshold", percent: 40 });
  });
  it("says flexible wins when it is not more expensive", () => {
    expect(flexBreakEven({ basic: 400, flex: 400, changeFee: 150 })).toEqual({ kind: "always" });
  });
  it("says flexible never pays off when the extra is at least the change fee", () => {
    expect(flexBreakEven({ basic: 400, flex: 600, changeFee: 150 })).toEqual({ kind: "never" });
  });
});

describe("payerComparison", () => {
  it("includes card fees on one side and transfer fee and rate margin on the other", () => {
    expect(payerComparison({ cardPrice: 600, cardFeePct: 2, localPrice: 560, transferFee: 5, marginPct: 1 }))
      .toEqual({ card: 612, transfer: 570.6, cheaper: "transfer", difference: 41.4 });
  });
  it("reports a tie", () => {
    expect(payerComparison({ cardPrice: 100, cardFeePct: 0, localPrice: 100, transferFee: 0, marginPct: 0 }).cheaper).toBe("tie");
  });
});
