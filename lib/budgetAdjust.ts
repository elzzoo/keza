// lib/budgetAdjust.ts
// User-entered extras that change the real out-of-pocket total. Stored on the device only.
import type { KeyValueStore } from "@/lib/awardSeenStore";

export interface BudgetAdjust {
  cashExtrasUsd: number; // bags and fees the cash fare needs but award tickets may include
  purchaseFeePct: number; // card / FX fee charged when buying miles
}

export const NO_ADJUST: BudgetAdjust = { cashExtrasUsd: 0, purchaseFeePct: 0 };
const KEY = "keza_budget_adjust";

const clean = (n: unknown, max: number): number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0;

export function normaliseAdjust(v: Partial<BudgetAdjust> | null | undefined): BudgetAdjust {
  return { cashExtrasUsd: clean(v?.cashExtrasUsd, 100_000), purchaseFeePct: clean(v?.purchaseFeePct, 20) };
}

export function readAdjust(store: KeyValueStore | null): BudgetAdjust {
  if (!store) return NO_ADJUST;
  try {
    return normaliseAdjust(JSON.parse(store.getItem(KEY) ?? "null"));
  } catch {
    return NO_ADJUST;
  }
}

export function writeAdjust(store: KeyValueStore | null, v: Partial<BudgetAdjust>): BudgetAdjust {
  const n = normaliseAdjust(v);
  try {
    store?.setItem(KEY, JSON.stringify(n));
  } catch {
    /* ignore */
  }
  return n;
}
