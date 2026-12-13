import type { MilesOption } from "../costEngine";
import type { OptimizerDecision } from "../optimizer";
import type { Promotion } from "../promotions/parsers";

export type TripType = "oneway" | "roundtrip";
export type Stops    = "any" | "direct" | "with_stops";
export type Cabin    = "economy" | "premium" | "business" | "first";

export interface SearchParams {
  from: string;
  to: string;
  date: string;            // YYYY-MM-DD departure
  returnDate?: string;     // YYYY-MM-DD return leg (roundtrip only)
  tripType?: TripType;     // default "oneway"
  stops?: Stops;           // default "any"
  cabin?: Cabin;           // default "economy"
  passengers?: number;     // default 1
  userPrograms?: string[];
  cardMarket?: import("../cardMarket").CardMarket; // default "US"
}

export interface PriceConversion {
  originalAmount: number; // provider total for the party
  currency: string;
  rateToUsd: number;
  rateLoadedAt: string;
}

type PriceSource = "DUFFEL" | "AMADEUS" | "TP" | "SYNTHETIC";
type PriceConfidence = "HIGH" | "LOW" | "ESTIMATED";

export interface LegPriceEvidence {
  source?: PriceSource;
  confidence?: PriceConfidence;
  conversion?: PriceConversion;
}

// ─── Public API surface ──────────────────────────────────────────────────────
export interface FlightSegment {
  flightNumber: string;
  from: string;
  to: string;
  departure: string;
}

export function hasCompleteSegments(segments: FlightSegment[] | undefined): segments is FlightSegment[] {
  return !!segments?.length && segments.every(({ flightNumber, from, to, departure }) =>
    !!flightNumber && !!from && !!to && Number.isFinite(Date.parse(departure)),
  );
}

export interface FlightResult {
  outboundSegments?: FlightSegment[];
  returnSegments?: FlightSegment[];
  from: string;
  to: string;
  price: number;           // per-person outbound price for the requested cabin
  airlines: string[];
  stops?: number;
  duration?: number;
  tripType: TripType;
  returnPrice?: number;
  returnAirlines?: string[];
  outboundPriceEvidence?: LegPriceEvidence;
  returnPriceEvidence?: LegPriceEvidence;
  /** Catalogue discounts and their conditions, separate from the quoted fare. */
  cashPromotions?: Promotion[];
  returnCashPromotions?: Promotion[];
  totalPrice?: number;     // (price + returnPrice) × passengers
  cabin: Cabin;
  passengers: number;
  bookingLink?: string;    // Travelpayouts deep link (aviasales v3 only)

  // ── Cost comparison ────────────────────────────────────────────────────────
  cashCost: number;                       // total cash price
  milesCost: number;                      // total cost of best miles option
  savings: number;                        // |cashCost - milesCost|
  recommendation: "USE_MILES" | "USE_CASH" | "IF_HAVE_MILES";
  /** True when cashCost was estimated via CABIN_MULTIPLIER (no real cabin price
   *  from Duffel). In that case the miles-vs-cash comparison is unreliable, so
   *  recommendation is forced to "IF_HAVE_MILES" and the UI must show a disclaimer. */
  priceIsEstimate?: boolean;
  bestOption: MilesOption | null;         // cheapest miles scenario
  milesOptions: MilesOption[];            // ranked preview
  itineraryMilesOptions?: MilesOption[];  // complete list when the preview is capped
  explanation: string;                    // human-readable reason
  displayMessage: string;
  disclaimer: string;

  // ── Cabin price accuracy ───────────────────────────────────────────────────
  cabinPriceEstimated: boolean;   // true when price = economy × multiplier (not real cabin price)
  searchId: string;               // UUID per search — used for click tracking

  // ── Extra ──────────────────────────────────────────────────────────────────
  optimization: OptimizerDecision;
  /**
   * True when this flight entry was synthetically injected for an airline
   * known to fly the route but absent from Travelpayouts' index.
   * Price is indicative (derived from cheapest available TP fare).
   * UI must surface a "prix indicatif" disclaimer.
   */
  isSupplemental?: boolean;
  /** Data origin: Duffel (real-time booking API), Travelpayouts (cache-based), or synthetic */
  source?: PriceSource;
  /** How reliable the price is — HIGH = Duffel live price, LOW = TP cached, ESTIMATED = synthetic floor */
  priceConfidence?: PriceConfidence;

  // ── Verdict (for UI display) ───────────────────────────────────────────────
  /** Explicit verdict for user decision: "Cash wins / Miles win / Need transfer" */
  verdictLabel?: string;

  // ── Value Scoring (P5 Pricing Optimization) ────────────────────────────────────
  /** Value badge: "GREAT_DEAL" | "FAIR_DEAL" | "EXPENSIVE" | "UNKNOWN" */
  valueBadge?: string;
  /** CPP percentile (0-100): where this flight sits in the distribution */
  cppPercentile?: number;
  /** 7-day price trend: "up" | "down" | "stable" | "unknown" */
  priceTrend?: "up" | "down" | "stable" | "unknown";
  /** Cost per point reference values for the best miles option */
  cppStats?: {
    cpp: number;           // actual cost per point (cents)
    p25: number;           // 25th percentile
    p50: number;           // 50th percentile (median)
    p75: number;           // 75th percentile
  };

  // ── P5.2 Advanced Scoring ──────────────────────────────────────────────────────
  /** Scoring result from 6-signal aggregation (cabin, accessibility, price, connections, layover, carrier) */
  scoringResult?: {
    overallScore: number;   // 0-100
    breakdown: {
      cabin: number;
      accessibility: number;
      price: number;
      connections: number;
      layover: number;
      carrier: number;
    };
    reasoning: string;
  };
}

// ─── Cabin price multipliers (estimation when API doesn't filter by cabin) ───
export const CABIN_MULTIPLIER: Record<Cabin, number> = {
  economy:  1.0,
  premium:  1.8,
  business: 4.0,
  first:    6.5,
};

export interface CalendarDay {
  date: string;      // YYYY-MM-DD
  price: number;     // cheapest price USD
  stops: number;
  duration?: number;
}
