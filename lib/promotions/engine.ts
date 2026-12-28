import { parseJsonPromos, type Promotion } from "./parsers";
import { redis } from "@/lib/redis";
import { logError } from "@/lib/logger";
import type { FlightSegment, PriceConversion } from "@/lib/engine/types";

export const PROMOS_KEY = "keza:promotions";
// 35-day TTL — cron refreshes every 30 days, giving a 5-day safety window
export const PROMOS_TTL_SECONDS = 35 * 24 * 60 * 60;

export async function loadPromotions(): Promise<Promotion[]> {
  try {
    const raw = await redis.get<unknown[]>(PROMOS_KEY);
    if (!raw || !Array.isArray(raw)) return [];
    return parseJsonPromos(raw);
  } catch {
    logError("[promotions] failed to load from Redis, returning empty");
    return [];
  }
}

export interface NormalizedFlight {
  from: string;
  to: string;
  price: number;
  airlines: string[];
  duration?: number;
  stops?: number;
  bookingLink?: string;
  /**
   * True for synthetic entries injected via ROUTE_AIRLINE_SUPPLEMENTS —
   * airlines known to fly the route but not indexed by Travelpayouts.
   * The price is an indicative estimate (cheapest available fare on the route).
   * UI must show a "prix indicatif" warning for these flights.
   */
  isSupplemental?: boolean;
  /** Data origin: Duffel (real-time booking API), Travelpayouts (cache-based), or synthetic */
  source?: "DUFFEL" | "AMADEUS" | "TP" | "SYNTHETIC";
  /** How reliable the price is — HIGH = Duffel live price, LOW = TP cached, ESTIMATED = synthetic floor */
  priceConfidence?: "HIGH" | "LOW" | "ESTIMATED";
  /**
   * True when the price already reflects the requested cabin class (e.g. Duffel real-time).
   * When true, CABIN_MULTIPLIER must NOT be applied — the cabin is already priced in.
   */
  cabinResolved?: boolean;
  /** `price` buys both directions (per person); there is no separate return leg. */
  roundTrip?: boolean;
  cashPromotions?: Promotion[];
  segments?: FlightSegment[];
  priceConversion?: PriceConversion;
}

export function applyPromotions(
  flights: NormalizedFlight[],
  promotions: Promotion[]
): NormalizedFlight[] {
  const now = Date.now();
  const activePromos = promotions.filter((promo) =>
    !promo.validUntil || Date.parse(promo.validUntil) >= now
  );

  return flights.map((flight) => {
    const route = `${flight.from}-${flight.to}`.toUpperCase();
    const reverse = `${flight.to}-${flight.from}`.toUpperCase();
    const cashPromotions = activePromos.filter((promo) =>
      flight.airlines.some((airline) => airline.toLowerCase() === promo.airline.toLowerCase()) &&
      (!promo.routes?.length || promo.routes.some((key) => [route, reverse].includes(key.toUpperCase())))
    );
    return cashPromotions.length ? { ...flight, cashPromotions } : flight;
  });
}
