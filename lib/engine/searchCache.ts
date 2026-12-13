import type { FlightResult } from "./types";

const MAX_TTL_SECONDS = 3600;

function earliestPromotionExpiry(results: FlightResult[]): number {
  let earliest = Infinity;
  for (const result of results) {
    const offers = [
      result.bestOption,
      ...result.milesOptions,
      ...(result.cashPromotions ?? []),
      ...(result.returnCashPromotions ?? []),
    ];
    for (const offer of offers) {
      if (!offer) continue;
      const end = "type" in offer
        ? Date.parse(`${offer.promoValidUntil?.slice(0, 10)}T23:59:59.999Z`)
        : Date.parse(offer.validUntil ?? "");
      if (Number.isFinite(end)) earliest = Math.min(earliest, end + 1);
    }
  }
  return earliest;
}

export function isUsableSearchCache(cached: unknown, now = Date.now()): cached is FlightResult[] {
  // Older entries lack leg evidence and may include adjusted fares or undated bonus prices.
  return Array.isArray(cached) && cached.length > 0 &&
    cached.every((result) => result?.outboundPriceEvidence && Array.isArray(result.milesOptions)) &&
    cached.every((result) => [result.bestOption, ...result.milesOptions].every(
      (option) => !option?.via?.startsWith("Achat ") || !!option.acquisitionMethod,
    )) &&
    earliestPromotionExpiry(cached) > now;
}

export function searchCacheTtl(results: FlightResult[], now = Date.now()): number {
  return Math.min(MAX_TTL_SECONDS, Math.floor((earliestPromotionExpiry(results) - now) / 1000));
}
