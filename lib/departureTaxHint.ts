import { airportsMap } from "@/data/airports";
import { DEPARTURE_TAXES, getDepartureTax, type DepartureTax } from "@/data/departureTaxes";
import { haversineDistanceKm } from "@/lib/dynamicAwardEngine";

const longHaulThresholdKm: Partial<Record<string, number>> = {
  GB: 8851,
  DE: 6000,
  FR: 5500,
};

function summarizeTax({ country, longHaulEconomy, currency, confidence }: DepartureTax) {
  return { country, amount: longHaulEconomy, currency, confidence };
}

export function getDepartureTaxHint(from: string, to: string) {
  const origin = airportsMap[from.trim().toUpperCase()];
  const destination = airportsMap[to.trim().toUpperCase()];
  if (!origin || !destination) return null;

  const threshold = longHaulThresholdKm[origin.iso2];
  const tax = getDepartureTax(origin.iso2);
  if (threshold === undefined || !tax) return null;

  const distance = haversineDistanceKm(origin.lat, origin.lon, destination.lat, destination.lon);
  if (!(distance > threshold)) return null;

  return {
    ...summarizeTax(tax),
    name: tax.name,
    sourceUrl: tax.sourceUrl,
    verifiedAt: tax.verifiedAt,
    alternatives: DEPARTURE_TAXES
      .filter((other) => other.country !== tax.country && other.longHaulEconomy < tax.longHaulEconomy)
      .map(summarizeTax),
  };
}
