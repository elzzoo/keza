// data/milesPrices.ts
// Market value per mile per program (cents USD).
//
// IMPORTANT: These are MARKET VALUES (economic value of a mile from user perspective),
// NOT airline purchase prices. This ensures fair cash vs miles comparison.
//
// Confidence levels:
//   HIGH   → well-established program with stable valuations
//   MEDIUM → program with variable value depending on redemption
//   LOW    → fallback estimate, less data available

export type Confidence = "HIGH" | "MEDIUM" | "LOW";

export interface MilesPriceRecord {
  program: string;
  valueCents: number;         // market value in cents (e.g. 1.5 = $0.015/mile)
  confidence: Confidence;
  lastUpdated: string;        // ISO date — flag if stale > 90 days
  source?: string;            // public valuation the number was read from, on lastUpdated
}

// Default fallback: $0.014 per mile (1.4 cents)
// Can be overridden via DEFAULT_MILE_VALUE_CENTS env var
export const DEFAULT_MILE_VALUE_CENTS = parseFloat(
  process.env.DEFAULT_MILE_VALUE_CENTS ?? "1.4"
);

export const MILES_PRICES: MilesPriceRecord[] = [
  // ─── Airline loyalty programs ─────────────────────────────────────────────
  {
    program: "Flying Blue",
    valueCents: 1.45,          // Air France/KLM — good sweet spots on promo rewards
    confidence: "HIGH",
    lastUpdated: "2026-12-01", source: "thepointsguy.com",
  },
  {
    program: "Turkish Miles&Smiles",
    valueCents: 1.1,          // Post-2023 devaluation, average value on Star Alliance
    confidence: "HIGH",
    lastUpdated: "2026-12-01", source: "thepointsguy.com",
  },
  {
    program: "Emirates Skywards",
    valueCents: 1.0,          // Good for Emirates metal, lower elsewhere
    confidence: "HIGH",
    lastUpdated: "2026-12-01", source: "thepointsguy.com",
  },
  {
    program: "Qatar Privilege Club",
    valueCents: 1.25,          // Solid value on Oneworld awards
    confidence: "HIGH",
    lastUpdated: "2026-12-02", source: "upgradedpoints.com",
  },
  {
    program: "British Airways Avios",
    valueCents: 1.35,          // Great for short-haul, decent long-haul
    confidence: "HIGH",
    lastUpdated: "2026-12-01", source: "thepointsguy.com",
  },
  {
    program: "Ethiopian ShebaMiles",
    valueCents: 1.2,          // Limited availability, lower liquidity
    confidence: "MEDIUM",
    lastUpdated: "2026-04-20",
  },
  {
    program: "Air Canada Aeroplan",
    valueCents: 1.4,          // Strong program with good partner availability
    confidence: "HIGH",
    lastUpdated: "2026-12-01", source: "thepointsguy.com",
  },
  {
    program: "United MileagePlus",
    valueCents: 1.2,          // Dynamic pricing, average value declining
    confidence: "HIGH",
    lastUpdated: "2026-12-01", source: "thepointsguy.com",
  },

  // ─── Transferable currencies ──────────────────────────────────────────────
  // These reflect the "effective" value when transferred to a partner program.
  {
    program: "Amex MR",
    valueCents: 1.6,          // Premium points — many 1:1 transfer partners
    confidence: "HIGH",
    lastUpdated: "2026-04-20",
  },
  {
    program: "Chase UR",
    valueCents: 1.5,          // Flexible — strong transfer partners
    confidence: "HIGH",
    lastUpdated: "2026-04-20",
  },
  {
    program: "Citi ThankYou",
    valueCents: 1.4,          // Fewer partners but still good
    confidence: "MEDIUM",
    lastUpdated: "2026-04-20",
  },
  {
    program: "Capital One Miles",
    valueCents: 1.4,          // Growing partner list
    confidence: "MEDIUM",
    lastUpdated: "2026-04-20",
  },

  // ─── Additional airline loyalty programs ──────────────────────────────────
  // ─── Niche/regional programs (score-3, no transfer partners) ────────────────
  // Values reflect true accessibility-adjusted cost. These appear for users who
  // already hold these miles, not as headline recommendations.
  { program: "South African Voyager",       valueCents: 1.1, confidence: "LOW",    lastUpdated: "2026-04-28" },
  { program: "Air China PhoenixMiles",      valueCents: 1.0, confidence: "LOW",    lastUpdated: "2026-04-28" },
  { program: "China Eastern Eastern Miles", valueCents: 1.0, confidence: "LOW",    lastUpdated: "2026-04-28" },
  { program: "EgyptAir Plus",               valueCents: 1.0, confidence: "LOW",    lastUpdated: "2026-04-28" },
  { program: "SriLankan FlySmiLes",         valueCents: 1.0, confidence: "LOW",    lastUpdated: "2026-04-28" },
  { program: "COPA ConnectMiles",           valueCents: 1.0, confidence: "LOW",    lastUpdated: "2026-04-28" },
  { program: "Royal Jordanian Royal Plus",  valueCents: 1.0, confidence: "LOW",    lastUpdated: "2026-04-28" },
  { program: "Garuda GarudaMiles",          valueCents: 1.0, confidence: "LOW",    lastUpdated: "2026-04-28" },

  { program: "Delta SkyMiles",              valueCents: 1.2, confidence: "HIGH",   lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  { program: "AAdvantage",                  valueCents: 1.45, confidence: "HIGH",   lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  { program: "LifeMiles",                   valueCents: 1.65, confidence: "MEDIUM", lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  { program: "ANA Mileage Club",            valueCents: 1.3, confidence: "HIGH",   lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  { program: "Singapore KrisFlyer",         valueCents: 1.25, confidence: "HIGH",   lastUpdated: "2026-12-01", source: "thepointsguy.com" }, // raised 1.4→1.6: consensus 1.5–2.0¢ for ASIA-NA/EU premium redemptions
  { program: "Etihad Guest",                valueCents: 1.1, confidence: "MEDIUM", lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  { program: "Iberia Avios Plus",           valueCents: 1.35, confidence: "MEDIUM", lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  {
    program: "LATAM Pass",
    valueCents: 1.3,
    confidence: "MEDIUM",
    lastUpdated: "2026-04-28",
  },
  { program: "Lufthansa Miles & More",      valueCents: 1.3, confidence: "HIGH",   lastUpdated: "2026-12-02", source: "upgradedpoints.com" },
  { program: "Korean Air SKYPASS",          valueCents: 1.6, confidence: "MEDIUM", lastUpdated: "2026-12-02", source: "upgradedpoints.com" },
  { program: "Virgin Atlantic Flying Club", valueCents: 1.5, confidence: "HIGH",   lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  { program: "Cathay Pacific Asia Miles",   valueCents: 1.3, confidence: "MEDIUM", lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  { program: "Qantas Frequent Flyer",       valueCents: 1.25, confidence: "MEDIUM", lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  { program: "Japan Airlines Mileage Bank", valueCents: 1.3, confidence: "MEDIUM", lastUpdated: "2026-12-02", source: "upgradedpoints.com" },
  { program: "Alaska Mileage Plan",         valueCents: 1.6, confidence: "MEDIUM", lastUpdated: "2026-12-01", source: "thepointsguy.com" },
  { program: "Malaysia Airlines Enrich",    valueCents: 1.0, confidence: "MEDIUM", lastUpdated: "2026-05-28" }, // conservative: Enrich points have limited premium redemption partners
  // Transferable currencies (bank points)
  { program: "Bilt Rewards",               valueCents: 1.7, confidence: "MEDIUM", lastUpdated: "2026-05-17" },
];

// Fast lookup map: program name → market value in cents
export const MILES_PRICE_MAP: Map<string, number> = new Map(
  MILES_PRICES.map((r) => [r.program, r.valueCents])
);

// Confidence lookup
export const MILES_CONFIDENCE_MAP: Map<string, Confidence> = new Map(
  MILES_PRICES.map((r) => [r.program, r.confidence])
);
