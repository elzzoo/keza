import { SPECIAL_FARES, type SpecialFare } from "@/data/specialFares";
import type { FlightResult } from "@/lib/engine/types";

function normalizeAirline(airline: string): string {
  return airline.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// A fare only counts as a match when the airline really sells a confirmed flight
// on this search: estimated, synthetic or supplemental rows are guesses.
function isConfirmed(r: FlightResult): boolean {
  return !r.isSupplemental && r.source !== "SYNTHETIC" && r.priceConfidence !== "ESTIMATED" && !r.priceIsEstimate;
}

// No amount is computed: discounts apply to the base fare, and the share of
// taxes in the displayed price is unknown.
export function getStatusFareHints(results: FlightResult[], fares: readonly SpecialFare[] = SPECIAL_FARES) {
  const flightCounts = new Map<string, number>();

  for (const r of results) {
    if (r.airlines.length !== 1 || !Number.isFinite(r.price) || r.price <= 0 || !isConfirmed(r)) continue;
    const airline = normalizeAirline(r.airlines[0]);
    flightCounts.set(airline, (flightCounts.get(airline) ?? 0) + 1);
  }

  return fares.flatMap((fare) => {
    const flightCount = flightCounts.get(normalizeAirline(fare.airline));
    return flightCount ? [{ fare, flightCount }] : [];
  }).sort((a, b) => {
    if (a.fare.confidence !== b.fare.confidence) return a.fare.confidence === "official" ? -1 : 1;
    return (b.fare.maxDiscountPct ?? -1) - (a.fare.maxDiscountPct ?? -1);
  }).slice(0, 4);
}
