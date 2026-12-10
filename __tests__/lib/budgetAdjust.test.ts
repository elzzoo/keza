import { normaliseAdjust, readAdjust, writeAdjust, NO_ADJUST } from "@/lib/budgetAdjust";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

describe("budgetAdjust", () => {
  it("clamps negatives, NaN and huge values", () => {
    expect(normaliseAdjust({ cashExtrasUsd: -5, purchaseFeePct: NaN })).toEqual(NO_ADJUST);
    expect(normaliseAdjust({ cashExtrasUsd: 1e9, purchaseFeePct: 99 })).toEqual({ cashExtrasUsd: 100000, purchaseFeePct: 20 });
  });
  it("round-trips through a store and survives corrupt data", () => {
    const s = mem();
    writeAdjust(s, { cashExtrasUsd: 120, purchaseFeePct: 2.5 });
    expect(readAdjust(s)).toEqual({ cashExtrasUsd: 120, purchaseFeePct: 2.5 });
    s.setItem("keza_budget_adjust", "{oops");
    expect(readAdjust(s)).toEqual(NO_ADJUST);
    expect(readAdjust(null)).toEqual(NO_ADJUST);
  });
});
