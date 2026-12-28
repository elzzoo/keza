import "server-only";
import type { NormalizedFlight } from "../promotions/engine";
import { buildCostOptions } from "../costEngine";
import type { FlightInput } from "../costEngine";
import { optimizeMiles } from "../optimizer";
import type { Cabin, TripType, FlightResult, LegPriceEvidence, Stops } from "./types";
import { CABIN_MULTIPLIER } from "./types";
import { buildAviasalesUrl } from "./travelpayouts";
import { roundPrice } from "../roundPrice";
import type { CardMarket } from "../cardMarket";

export { CABIN_MULTIPLIER };

const PRICE_CONFIDENCE_RANK = { ESTIMATED: 0, LOW: 1, HIGH: 2 };

function legPriceEvidence(flight: NormalizedFlight, cabinEstimated: boolean): LegPriceEvidence {
  return {
    source: flight.source,
    confidence: cabinEstimated || flight.isSupplemental || flight.source === "SYNTHETIC"
      ? "ESTIMATED"
      : flight.priceConfidence,
    conversion: flight.priceConversion,
  };
}

// ─── Enrich a single flight into a FlightResult ──────────────────────────────

/**
 * Convert a NormalizedFlight to a FlightResult with full cost comparison and miles options.
 *
 * Applies cabin price multipliers (if needed), builds cost options via buildCostOptions,
 * applies program optimization, and generates booking links. Handles both one-way and
 * roundtrip flights with optional return flight pairing.
 *
 * @param f - Normalized flight from provider (Duffel/TP)
 * @param cabin - Cabin class (economy, premium, business, first)
 * @param passengers - Number of passengers
 * @param userPrograms - Array of program names to prioritize
 * @param tripType - "oneway" or "roundtrip"
 * @param effectivePrices - Map of program → effective mile value (cents)
 * @param returnFlight - Optional return flight for roundtrip
 * @param searchDate - Departure date (YYYY-MM-DD) for booking link generation
 * @param returnDate - Return date (YYYY-MM-DD) for roundtrip booking links
 * @returns FlightResult with complete cost comparison and recommendation
 */
export function enrich(
  f: NormalizedFlight,
  cabin: Cabin,
  passengers: number,
  userPrograms: string[],
  tripType: TripType,
  effectivePrices: Map<string, number>,
  returnFlight?: NormalizedFlight,
  searchDate?: string,
  returnDate?: string,
  cardMarket?: CardMarket,
): FlightResult {
  // Duffel flights already price the exact cabin — don't double-apply the multiplier.
  const outboundMultiplier = f.cabinResolved ? 1 : CABIN_MULTIPLIER[cabin];
  const returnMultiplier   = returnFlight?.cabinResolved ? 1 : CABIN_MULTIPLIER[cabin];

  // Cabin multipliers must be positive finite values (guard against data corruption)
  if (!Number.isFinite(outboundMultiplier) || outboundMultiplier <= 0) {
    throw new Error(`[enrich] Invalid outbound cabin multiplier: ${outboundMultiplier}`);
  }
  if (returnFlight && (!Number.isFinite(returnMultiplier) || returnMultiplier <= 0)) {
    throw new Error(`[enrich] Invalid return cabin multiplier: ${returnMultiplier}`);
  }

  const outboundPrice = roundPrice(f.price * outboundMultiplier);
  const returnPrice   = returnFlight
    ? roundPrice(returnFlight.price * returnMultiplier)
    : undefined;

  // Round once, on the group total, so a supplier's group quote is not off by cents.
  const totalPrice = roundPrice(
    (f.price * outboundMultiplier + (returnFlight ? returnFlight.price * returnMultiplier : 0)) * passengers,
  );

  // Debug logging for zero prices
  if (totalPrice <= 0) {
    console.warn(`[enrich] Zero totalPrice calculated: ${f.from}→${f.to} | outboundPrice=${outboundPrice} returnPrice=${returnPrice} passengers=${passengers} | raw price=${f.price} multiplier=${outboundMultiplier}`);
  }

  // Estimated cabin prices should remain within 10x base price (sanity check)
  const basePrice = returnPrice !== undefined
    ? roundPrice((f.price + (returnFlight?.price ?? 0)) * passengers)
    : roundPrice(f.price * passengers);
  if (totalPrice > basePrice * 10) {
    throw new Error(`[enrich] Estimated cabin price exceeded 10x multiplier: ${totalPrice} > ${basePrice * 10}`);
  }

  const flightInput: FlightInput = {
    from: f.from,
    to: f.to,
    totalPrice,
    airlines: f.airlines,
    returnAirlines: returnFlight?.airlines,
    stops: f.stops ?? 0,
    cabin,
    tripType,
    passengers,
    cardMarket,
  };

  const comparison  = buildCostOptions(flightInput, effectivePrices);

  const optimization = optimizeMiles(f.airlines, userPrograms);

  const outboundCabinEstimated = !f.cabinResolved && cabin !== "economy";
  const returnCabinEstimated = !!returnFlight && !returnFlight.cabinResolved && cabin !== "economy";
  const outboundPriceEvidence = legPriceEvidence(f, outboundCabinEstimated);
  const returnPriceEvidence = returnFlight && legPriceEvidence(returnFlight, returnCabinEstimated);
  const confidenceRank = (leg: LegPriceEvidence) => leg.confidence ? PRICE_CONFIDENCE_RANK[leg.confidence] : 1;
  const weakestEvidence = returnPriceEvidence && confidenceRank(returnPriceEvidence) < confidenceRank(outboundPriceEvidence)
    ? returnPriceEvidence
    : outboundPriceEvidence;
  const priceIsEstimate = weakestEvidence.confidence === "ESTIMATED";
  const safeRecommendation = priceIsEstimate ? "IF_HAVE_MILES" : comparison.recommendation;

  const result: FlightResult = {
    from: f.from,
    to: f.to,
    price: outboundPrice,
    airlines: f.airlines,
    stops: f.stops,
    duration: f.duration,
    tripType,
    cabin,
    passengers,
    totalPrice,
    cashCost:            comparison.cashCost > 0 ? comparison.cashCost : totalPrice, // Fallback to totalPrice if comparison returned 0
    milesCost:           comparison.milesCost,
    savings:             comparison.savings,
    recommendation:      safeRecommendation,
    bestOption:          comparison.bestOption,
    milesOptions:        comparison.milesOptions,
    itineraryMilesOptions: comparison.itineraryMilesOptions,
    explanation:         comparison.explanation,
    displayMessage:      comparison.displayMessage,
    disclaimer:          comparison.disclaimer,
    cabinPriceEstimated: outboundCabinEstimated || returnCabinEstimated,
    outboundSegments: f.segments,
    returnSegments: returnFlight?.segments,
    outboundPriceEvidence,
    returnPriceEvidence,
    cashPromotions: f.cashPromotions,
    returnCashPromotions: returnFlight?.cashPromotions,
    searchId:            "",   // filled by caller; placeholder here
    optimization,
  };

  if (priceIsEstimate) result.priceIsEstimate = true;

  if (f.isSupplemental || returnFlight?.isSupplemental) result.isSupplemental = true;
  if (f.source)            result.source            = f.source;
  result.priceConfidence = weakestEvidence.confidence;

  if (returnPrice !== undefined) {
    result.returnPrice    = returnPrice;
    result.returnAirlines = returnFlight?.airlines;
  }
  // A round-trip fare has no separate return leg; its carrier flies both ways.
  if (f.roundTrip) result.returnAirlines = f.airlines;

  if (f.source === "DUFFEL" && f.bookingLink) {
    // Duffel provides a real-time booking link — always prefer it over a generic
    // Aviasales search URL, even for roundtrips. Duffel links are HIGH confidence.
    result.bookingLink = f.bookingLink;
  } else if (tripType === "roundtrip" && searchDate && returnDate && f.from && f.to) {
    // Round-trip TP: build a proper RT Aviasales search URL.
    // ALWAYS build from f.from / f.to (already rebranded by rebrandRoute) rather
    // than re-using f.bookingLink which may contain a stale/incorrect origin.
    const cabinClass = cabin === "premium" ? "premium" : cabin === "business" ? "business" : cabin === "first" ? "first" : "economy";
    result.bookingLink = buildAviasalesUrl(f.from, f.to, searchDate, returnDate, passengers, cabinClass);
  } else if (searchDate && f.from && f.to) {
    // One-way: ALWAYS build from known f.from/f.to to guarantee correct origin.
    // Do NOT fall through to f.bookingLink (TP v3 deep links may carry wrong origin
    // after metro-code fallback attempts, e.g. DKR appearing in a DXB→JFK link).
    const cabinClass = cabin === "premium" ? "premium" : cabin === "business" ? "business" : cabin === "first" ? "first" : "economy";
    result.bookingLink = buildAviasalesUrl(f.from, f.to, searchDate, undefined, passengers ?? 1, cabinClass);
  }

  return result;
}

/**
 * Merge NormalizedFlight arrays from multiple providers with smart deduplication.
 *
 * Combines primary and secondary flight lists, deduplicates by (sorted airlines, stops),
 * and applies source-aware merging: Duffel (HIGH confidence) is preferred over
 * Travelpayouts (LOW confidence) for the same flight pairing. Preserves booking links
 * across merges to inherit fallback TP links when Duffel lacks them.
 *
 * @param primary - Primary flight array (typically Duffel)
 * @param secondary - Secondary flight array (typically Travelpayouts)
 * @returns Merged array with duplicates removed, sorted airlines in keys, cheapest per pairing
 */
export function mergeFlights(primary: NormalizedFlight[], secondary: NormalizedFlight[]): NormalizedFlight[] {
  const all = [...primary, ...secondary];
  if (all.length === 0) return [];

  const best = new Map<string, NormalizedFlight>();
  for (const f of all) {
    const key = `${[...f.airlines].sort().join(",")}::${f.stops ?? 0}`;
    const existing = best.get(key);
    if (!existing) {
      best.set(key, f);
    } else {
      // HIGH confidence covers both real-time GDS sources (Duffel, Amadeus) —
      // treat them as one tier so either can win over TP's cached LOW-confidence data.
      const fIsHigh = f.priceConfidence === "HIGH";
      const existingIsHigh = existing.priceConfidence === "HIGH";
      if (fIsHigh && !existingIsHigh) {
        // New entry is real-time (HIGH confidence) — prefer it over TP; inherit TP booking link if it has none
        best.set(key, { ...f, bookingLink: f.bookingLink ?? existing.bookingLink });
      } else if (!fIsHigh && existingIsHigh) {
        // Existing is real-time — keep it; only carry over TP booking link if it lacks one
        if (!existing.bookingLink && f.bookingLink) {
          best.set(key, { ...existing, bookingLink: f.bookingLink });
        }
      } else if (f.price < existing.price) {
        // Same source tier — keep the cheaper one
        best.set(key, { ...f, bookingLink: f.bookingLink ?? existing.bookingLink });
      }
    }
  }

  return Array.from(best.values());
}

// ─── Filter by stops preference ──────────────────────────────────────────────

/**
 * Filter flights by connection preference (direct, with-stops, or any).
 *
 * @param flights - Array of flights to filter
 * @param stops - Filter mode: "direct" (0 stops), "with_stops" (>0 stops), or "any" (all)
 * @returns Filtered subset of flights matching the stops preference
 */
export function filterByStops(flights: NormalizedFlight[], stops: Stops): NormalizedFlight[] {
  if (stops === "any") return flights;
  if (stops === "direct") return flights.filter((f) => (f.stops ?? 0) === 0);
  return flights.filter((f) => (f.stops ?? 0) > 0);
}
