import { isMilesPurchase } from "./milesOption";
// lib/paymentPaths.ts
// Turns search results into ranked "ways to pay" plus an honest verdict.
import type { FlightResult } from "@/lib/engine/types";
import { NO_ADJUST, type BudgetAdjust } from "@/lib/budgetAdjust";
import { programCanBook } from "@/lib/alliancePrograms";
import { computeHonestVerdict, type Evidence, type HonestVerdict } from "@/lib/honestVerdict";

export type PathKind = "CASH" | "MILES_DIRECT" | "MILES_ALLIANCE" | "MILES_TRANSFER" | "MILES_PURCHASE";

export interface PaymentPath {
  kind: PathKind;
  label: string; // program or airline
  detail: string;
  totalUsd: number;
  evidence: Evidence;
  taxesUsd?: number;
  promoBonusPct?: number;
  promoValidUntil?: string;
  stops?: number;
  airlineCodes: string[];
  /** Amount the user added (USD); 0 when the figure is the engine's own. */
  adjustedByUsd?: number;
  /** Cash fare of the very flight this miles path is priced on (comparison on the same flight). */
  sameFlightCashUsd?: number;
}

export interface PaymentPathsView {
  bestMilesProgram?: string;
  bestMiles?: { path: PaymentPath; flight: FlightResult; program: string };
  paths: PaymentPath[]; // cheapest first
  verdict: HonestVerdict | null;
}

function isIndicative(r: FlightResult): boolean {
  return r.isSupplemental === true || r.source === "SYNTHETIC" || r.source === undefined;
}

function cashEvidence(r: FlightResult): Evidence {
  if (r.priceIsEstimate || r.cabinPriceEstimated || r.priceConfidence === "ESTIMATED") return "ESTIMATED";
  return r.priceConfidence === "HIGH" ? "VERIFIED" : "ESTIMATED";
}

const KIND_BY_TYPE = {
  DIRECT: "MILES_DIRECT",
  ALLIANCE: "MILES_ALLIANCE",
  TRANSFER: "MILES_TRANSFER",
} as const;

export interface SeatEvidence {
  seenAt: string;
  seats: number;
}

export function buildPaymentPaths(
  results: FlightResult[],
  now: Date = new Date(),
  seatLookup?: (program: string, flight: FlightResult) => SeatEvidence | null,
  adjust: BudgetAdjust = NO_ADJUST,
): PaymentPathsView {
  const sourced = results.filter((r) => !isIndicative(r) && r.cashCost > 0);
  if (sourced.length === 0) return { paths: [], verdict: null };

  const cheapest = sourced.reduce((a, b) => (b.cashCost < a.cashCost ? b : a));
  const paths: PaymentPath[] = [
    {
      kind: "CASH",
      label: cheapest.airlines.join(" + ") || "—",
      detail: (cheapest.stops ?? 0) === 0 ? "direct" : `${cheapest.stops} stop${(cheapest.stops ?? 0) > 1 ? "s" : ""}`,
      totalUsd: cheapest.cashCost + adjust.cashExtrasUsd,
      adjustedByUsd: adjust.cashExtrasUsd || undefined,
      evidence: cashEvidence(cheapest),
      stops: cheapest.stops,
      airlineCodes: cheapest.airlines ?? [],
    },
  ];

  // Best miles option per acquisition type, keeping the flight it belongs to.
  const bestByType = new Map<FlightResult["milesOptions"][number]["type"] | "PURCHASE", { r: FlightResult; o: FlightResult["milesOptions"][number] }>();
  for (const r of sourced) {
    for (const o of r.milesOptions ?? []) {
      if (!(o.totalMilesCost > 0)) continue;
      // A program that cannot book this flight's carriers is never a payment path.
      if (!programCanBook(o.program, [...(r.airlines ?? []), ...(r.returnAirlines ?? [])])) continue;
      // Several times the cash price is noise, not an option (e.g. a 3:1 hotel-points transfer).
      if (o.totalMilesCost > (cheapest.cashCost + adjust.cashExtrasUsd) * 2.5) continue;
      // A cached price built on an expired bonus is no longer trustworthy.
      if (o.promoValidUntil && Date.parse(`${o.promoValidUntil.slice(0, 10)}T23:59:59.999Z`) < now.getTime()) continue;
      // Buying miles outright is a different path from transferring bank points.
      const bucket = isMilesPurchase(o) ? "PURCHASE" : o.type;
      const cur = bestByType.get(bucket);
      if (!cur || o.totalMilesCost < cur.o.totalMilesCost) bestByType.set(bucket, { r, o });
    }
  }
  let bestMiles: PaymentPathsView["bestMiles"];
  for (const [bucket, { r, o }] of bestByType) {
    const fee = bucket === "PURCHASE" ? (Math.max(0, o.totalMilesCost - (o.taxes || 0)) * adjust.purchaseFeePct) / 100 : 0;
    const path: PaymentPath = {
      kind: bucket === "PURCHASE" ? "MILES_PURCHASE" : KIND_BY_TYPE[bucket],
      label: o.via ? `${o.program} (${o.via})` : o.program,
      detail: [...new Set([...(r.airlines ?? []), ...(r.returnAirlines ?? [])])].join(" + "),
      totalUsd: o.totalMilesCost + fee,
      adjustedByUsd: fee || undefined,
      // Bought-mile prices are unsourced and undated in our data.
      evidence: bucket === "PURCHASE" ? "UNKNOWN" : "ESTIMATED",
      taxesUsd: o.taxes,
      sameFlightCashUsd: r.cashCost > 0 ? r.cashCost : undefined,
      promoBonusPct: o.promoBonusPct,
      promoValidUntil: o.promoValidUntil,
      stops: r.stops,
      airlineCodes: r.airlines ?? [],
    };
    paths.push(path);
    if (bucket !== "PURCHASE" && (!bestMiles || path.totalUsd < bestMiles.path.totalUsd)) {
      bestMiles = { path, flight: r, program: o.program };
    }
  }
  paths.sort((a, b) => a.totalUsd - b.totalUsd);

  const seat = bestMiles && seatLookup ? seatLookup(bestMiles.program, bestMiles.flight) : null;
  const verdict = computeHonestVerdict({
    cashTotal: cheapest.cashCost + adjust.cashExtrasUsd,
    milesTotalCost: bestMiles?.path.totalUsd,
    milesProgram: bestMiles?.path.label,
    cashEvidence: cashEvidence(cheapest),
    milesEvidence: "ESTIMATED",
    availability: seat ? "VERIFIED" : "UNKNOWN",
    availabilityCheckedAt: seat?.seenAt,
    seatsAvailable: seat?.seats,
    promoValidUntil: bestMiles?.path.promoValidUntil,
    stops: bestMiles?.path.stops,
    travellers: bestMiles?.flight.passengers,
    now,
  });
  return { paths, verdict, bestMilesProgram: bestMiles?.path.label, bestMiles };
}
