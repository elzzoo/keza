// lib/flightComparisons.ts
// Same-flight comparison: for each of the cheapest sourced flights, its cash fare next to the best
// miles option that can actually book it. Nothing here confirms an award seat.
import type { FlightResult } from "@/lib/engine/types";
import { programCanBook } from "@/lib/alliancePrograms";
import { NO_ADJUST, type BudgetAdjust } from "@/lib/budgetAdjust";

export interface FlightComparison {
  searchId: string;
  carriers: string[];
  stops: number;
  cashUsd: number;
  cashEstimated: boolean;
  bestMiles?: { program: string; via?: string; purchase: boolean; totalUsd: number; taxesUsd?: number };
  /** cash - miles, only when a miles option exists; negative means miles cost more. */
  deltaUsd?: number;
}

export function compareByFlight(results: FlightResult[], now: Date = new Date(), max = 5, adjust: BudgetAdjust = NO_ADJUST): FlightComparison[] {
  const sourced = results.filter((r) => r.source !== undefined && r.source !== "SYNTHETIC" && !r.isSupplemental && r.cashCost > 0);
  const out: FlightComparison[] = [];
  for (const r of [...sourced].sort((a, b) => a.cashCost - b.cashCost).slice(0, max)) {
    const carriers = [...new Set([...(r.airlines ?? []), ...(r.returnAirlines ?? [])])];
    let best: FlightComparison["bestMiles"];
    for (const o of r.milesOptions ?? []) {
      if (!(o.totalMilesCost > 0)) continue;
      if (o.promoValidUntil && Date.parse(`${o.promoValidUntil.slice(0, 10)}T23:59:59.999Z`) < now.getTime()) continue;
      if (!programCanBook(o.program, carriers)) continue;
      // Same noise cap as buildPaymentPaths: several times the cash fare is not an option.
      if (o.totalMilesCost > (r.cashCost + adjust.cashExtrasUsd) * 2.5) continue;
      const purchase = o.type === "TRANSFER" && !!o.via?.startsWith("Achat");
      const total = o.totalMilesCost + (purchase ? (Math.max(0, o.totalMilesCost - (o.taxes || 0)) * adjust.purchaseFeePct) / 100 : 0);
      if (!best || total < best.totalUsd) {
        best = { program: o.program, via: o.via, purchase, totalUsd: total, taxesUsd: o.taxes };
      }
    }
    out.push({
      searchId: r.searchId,
      carriers,
      stops: r.stops ?? 0,
      cashUsd: r.cashCost + adjust.cashExtrasUsd,
      cashEstimated: !!(r.priceIsEstimate || r.cabinPriceEstimated) || r.priceConfidence !== "HIGH",
      bestMiles: best,
      // A round trip with no return leg priced would compare a one-way fare to round-trip miles.
      deltaUsd: best && !(r.tripType === "roundtrip" && !(r.returnAirlines?.length)) ? r.cashCost + adjust.cashExtrasUsd - best.totalUsd : undefined,
    });
  }
  return out;
}
