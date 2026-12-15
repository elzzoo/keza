import { SPECIAL_FARES, type SpecialFare } from "@/data/specialFares";
import type { FlightResult } from "@/lib/engine/types";

function normalizeAirline(airline: string): string {
  return airline.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function getStatusFareHints(results: FlightResult[], fares: readonly SpecialFare[] = SPECIAL_FARES) {
  const pricesByAirline = new Map<string, { cheapestPriceUsd: number; flightCount: number }>();

  for (const { airlines, price } of results) {
    if (airlines.length !== 1 || !Number.isFinite(price) || price <= 0) continue;

    const airline = normalizeAirline(airlines[0]);
    const summary = pricesByAirline.get(airline);
    pricesByAirline.set(airline, {
      cheapestPriceUsd: Math.min(summary?.cheapestPriceUsd ?? price, price),
      flightCount: (summary?.flightCount ?? 0) + 1,
    });
  }

  return fares.flatMap((fare) => {
    const summary = pricesByAirline.get(normalizeAirline(fare.airline));
    if (!summary) return [];

    return [{
      fare,
      ...summary,
      estimatedSavingUsd: fare.maxDiscountPct === null
        ? null
        : summary.cheapestPriceUsd * fare.maxDiscountPct / 100,
    }];
  }).sort((a, b) => {
    if (a.fare.confidence !== b.fare.confidence) return a.fare.confidence === "official" ? -1 : 1;
    return (b.estimatedSavingUsd ?? -1) - (a.estimatedSavingUsd ?? -1);
  }).slice(0, 4);
}
