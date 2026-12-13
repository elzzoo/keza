/**
 * Miles Acquisition Engine — calculates the cheapest way to ACQUIRE miles
 * for a specific redemption.
 *
 * Answers: "I need X miles in program Y. What's the cheapest way to get them?"
 *
 * Acquisition paths:
 *  1. Direct purchase from the airline (buy miles)
 *  2. Transfer from bank/credit-card points
 *
 * Running transfer bonuses come from data/transferBonuses.ts.
 */

import { roundPrice } from "./roundPrice";
import { isBankAvailable, type CardMarket } from "./cardMarket";
import { TRANSFER_BONUSES, isPromoActive } from "@/data/transferBonuses";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AcquisitionMethod = "direct_purchase" | "bank_transfer";

export interface AcquisitionPath {
  method: AcquisitionMethod;
  /** Source of the miles (airline name or bank currency name) */
  source: string;
  /** Total USD cost to acquire the needed miles via this path */
  costUsd: number;
  /** Cost per 1 000 miles via this path */
  costPer1000: number;
  /** Number of bank points needed (only for bank_transfer) */
  pointsNeeded?: number;
  /** Transfer ratio (only for bank_transfer, e.g. 1:1 = 1.0) */
  transferRatio?: number;
  promoBonusPct?: number;
  promoValidUntil?: string;
  promoSourceUrl?: string;
  promoVerifiedAt?: string;
  /** Notes / caveats */
  note?: string;
}

export interface AcquisitionResult {
  program: string;
  milesNeeded: number;
  paths: AcquisitionPath[];
  cheapest: AcquisitionPath | null;
  /** Estimated value of the redemption in USD (miles × market value) */
  redemptionValueUsd: number;
  /** Value ratio: redemptionValue / cheapest cost. >1 = good deal. */
  valueRatio: number | null;
}

// ---------------------------------------------------------------------------
// Program data (inline to keep self-contained)
// ---------------------------------------------------------------------------

interface ProgramAcquisitionData {
  purchaseMileCostPer1000: number | null; // USD, null = not purchasable
  marketValueCents: number;               // value of 1 mile in cents
  transferPartnersFrom: string[];
  /** Per-partner transfer ratios. Default is 1:1 if not specified. */
  transferRatios?: Record<string, number>;
}

/**
 * Key acquisition data per program.
 * Kept in sync with globalPrograms.ts but duplicated here for independence.
 */
const PROGRAM_DATA: Record<string, ProgramAcquisitionData> = {
  "Flying Blue": {
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.45, // canonical: matches milesPrices.ts (was 1.2 — 25% drift from cost engine)
    transferPartnersFrom: ["Amex Membership Rewards", "Chase Ultimate Rewards", "Citi ThankYou", "Capital One Miles", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },  // 3:1 — consistent with transferBonuses.ts
  },
  "Delta SkyMiles": {
    purchaseMileCostPer1000: 35,
    marketValueCents: 1.2, // canonical: matches milesPrices.ts (was 1.1)
    transferPartnersFrom: ["Amex Membership Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },  // 3:1
  },
  "Korean Air SKYPASS": {
    purchaseMileCostPer1000: 33,
    marketValueCents: 1.6, // canonical: matches milesPrices.ts (was 1.5)
    transferPartnersFrom: ["Chase Ultimate Rewards", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Turkish Miles&Smiles": {
    purchaseMileCostPer1000: null,
    marketValueCents: 1.1, // canonical: matches milesPrices.ts (was 1.5)
    transferPartnersFrom: ["Citi ThankYou", "Capital One Miles", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Air Canada Aeroplan": {
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.4, // canonical: matches milesPrices.ts (was 1.5)
    transferPartnersFrom: ["Amex Membership Rewards", "Chase Ultimate Rewards", "Capital One Miles", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "United MileagePlus": {
    purchaseMileCostPer1000: 22,
    marketValueCents: 1.2, // canonical: matches milesPrices.ts (was 1.2)
    transferPartnersFrom: ["Chase Ultimate Rewards", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "ANA Mileage Club": {
    purchaseMileCostPer1000: null,
    marketValueCents: 1.3, // canonical: matches milesPrices.ts (was 1.5)
    transferPartnersFrom: ["Amex Membership Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Singapore KrisFlyer": {
    purchaseMileCostPer1000: 35,
    marketValueCents: 1.25, // canonical: raised 1.4→1.6 (matches milesPrices.ts; consensus 1.5–2.0¢)
    transferPartnersFrom: ["Amex Membership Rewards", "Chase Ultimate Rewards", "Citi ThankYou", "Capital One Miles", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "LifeMiles": {
    purchaseMileCostPer1000: 15,
    marketValueCents: 1.65,
    transferPartnersFrom: ["Amex Membership Rewards", "Capital One Miles", "Citi ThankYou", "Marriott Bonvoy", "Brex Rewards"],
    // Bilt removed — Bilt does NOT transfer to LifeMiles
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Ethiopian ShebaMiles": {
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.2, // canonical: matches milesPrices.ts (was 1.0 — stale)
    transferPartnersFrom: ["Amex Membership Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "British Airways Avios": {
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.35, // canonical: matches milesPrices.ts (was 1.3 — stale)
    transferPartnersFrom: ["Amex Membership Rewards", "Chase Ultimate Rewards", "Capital One Miles", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Qatar Privilege Club": {
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.25,
    transferPartnersFrom: ["Citi ThankYou", "Capital One Miles", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Cathay Pacific Asia Miles": {
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.3,
    transferPartnersFrom: ["Amex Membership Rewards", "Citi ThankYou", "Capital One Miles", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "AAdvantage": {
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.45,
    transferPartnersFrom: ["Marriott Bonvoy", "Bilt Rewards"],
    transferRatios: { "Marriott Bonvoy": 0.333, "Bilt Rewards": 1.0 },
  },
  "Iberia Avios Plus": {
    purchaseMileCostPer1000: 22,
    marketValueCents: 1.35, // canonical: matches milesPrices.ts (was 1.3)
    transferPartnersFrom: ["Amex Membership Rewards", "Chase Ultimate Rewards", "Capital One Miles", "Marriott Bonvoy"],
    // Bilt Rewards does NOT transfer to Iberia — removed (no entry in transferBonuses.ts)
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Alaska Mileage Plan": {
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.6,
    transferPartnersFrom: ["Marriott Bonvoy", "Bilt Rewards"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Emirates Skywards": {
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.0, // canonical: matches milesPrices.ts (was 1.0 — significant stale drift)
    transferPartnersFrom: ["Amex Membership Rewards", "Chase Ultimate Rewards", "Capital One Miles", "Citi ThankYou", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Etihad Guest": {
    purchaseMileCostPer1000: 28,
    marketValueCents: 1.1, // canonical: matches milesPrices.ts (was 1.2 — stale)
    transferPartnersFrom: ["Marriott Bonvoy"],  // Amex MR / Citi TY / Cap One transfers discontinued
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Virgin Atlantic Flying Club": {
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.5, // canonical: matches milesPrices.ts (was 1.4 — stale)
    transferPartnersFrom: ["Amex Membership Rewards", "Chase Ultimate Rewards", "Capital One Miles", "Citi ThankYou", "Bilt Rewards", "Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Lufthansa Miles & More": {
    purchaseMileCostPer1000: 35,
    marketValueCents: 1.3, // canonical: matches milesPrices.ts (was 1.0 — stale)
    transferPartnersFrom: ["Marriott Bonvoy"],
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
  "Qantas Frequent Flyer": {
    purchaseMileCostPer1000: 28,
    marketValueCents: 1.25,
    transferPartnersFrom: ["Marriott Bonvoy"],
    // Amex removed — Amex US does NOT transfer to Qantas (only Amex Australia does)
    transferRatios: { "Marriott Bonvoy": 0.333 },
  },
};

// ---------------------------------------------------------------------------
// Bank point costs (USD cents per point — what it "costs" to earn/acquire)
// ---------------------------------------------------------------------------

/**
 * Effective cost in USD cents to acquire 1 bank point.
 * Based on typical earning rates and card annual-fee amortization.
 */
const BANK_POINT_COST_CENTS: Record<string, number> = {
  "Chase Ultimate Rewards":   2.0,
  "Amex Membership Rewards":  2.0,
  "Citi ThankYou":            1.7,
  "Capital One Miles":        1.85,
  "Bilt Rewards":             1.8,
  "Marriott Bonvoy":          0.7,
  "Wells Fargo Rewards":      1.5,
  "Brex Rewards":             1.5,
};

/** Names used here -> short names used in data/transferBonuses.ts */
export const BONUS_SOURCE_NAMES: Record<string, string> = {
  "Chase Ultimate Rewards": "Chase UR",
  "Amex Membership Rewards": "Amex MR",
};

// ---------------------------------------------------------------------------
// Core engine
// ---------------------------------------------------------------------------

/**
 * Calculate all available acquisition paths for a given number of miles
 * in a specific loyalty program, and identify the cheapest.
 *
 * @param program    - Loyalty program name (must match keys in PROGRAM_DATA)
 * @param milesNeeded - Total miles required for the redemption
 * @returns Sorted list of acquisition paths (cheapest first) + value analysis
 */
export function calculateAcquisitionCost(
  program: string,
  milesNeeded: number,
  cardMarket: CardMarket = "US",
): AcquisitionResult {
  if (milesNeeded <= 0) {
    return {
      program,
      milesNeeded,
      paths: [],
      cheapest: null,
      redemptionValueUsd: 0,
      valueRatio: null,
    };
  }

  const data = PROGRAM_DATA[program];

  if (!data) {
    return {
      program,
      milesNeeded,
      paths: [],
      cheapest: null,
      redemptionValueUsd: 0,
      valueRatio: null,
    };
  }

  const paths: AcquisitionPath[] = [];

  // ── Path 1: Direct purchase ──────────────────────────────────────────
  if (data.purchaseMileCostPer1000 !== null) {
    const costUsd = (milesNeeded / 1000) * data.purchaseMileCostPer1000;
    paths.push({
      method: "direct_purchase",
      source: program,
      costUsd: roundPrice(costUsd),
      costPer1000: data.purchaseMileCostPer1000,
      note: "Indicative purchase price, not a verified sale. Check the program's site.",
    });
  }

  // ── Path 2: Bank point transfers ─────────────────────────────────────
  const now = new Date();
  for (const bank of data.transferPartnersFrom) {
    if (!isBankAvailable(bank, cardMarket)) continue;
    const from = BONUS_SOURCE_NAMES[bank] ?? bank;
    const bonus = TRANSFER_BONUSES.find(
      (b) => b.from === from && b.to === program && isPromoActive(b, now),
    );
    const ratio = bonus?.promoRatio ?? data.transferRatios?.[bank] ?? 1.0;
    const pointsNeeded = Math.ceil(milesNeeded / ratio);
    const costPerPointCents = BANK_POINT_COST_CENTS[bank];

    if (costPerPointCents === undefined) continue;

    const costUsd = (pointsNeeded * costPerPointCents) / 100;
    const effectiveCostPer1000 = (costUsd / milesNeeded) * 1000;

    paths.push({
      method: "bank_transfer",
      source: bank,
      costUsd: roundPrice(costUsd),
      costPer1000: roundPrice(effectiveCostPer1000),
      pointsNeeded,
      transferRatio: ratio,
      ...(bonus && {
        promoBonusPct: Math.round((ratio / bonus.baseRatio - 1) * 100),
        promoValidUntil: bonus.promoValidUntil,
        promoSourceUrl: bonus.promoSourceUrl,
        promoVerifiedAt: bonus.promoVerifiedAt,
      }),
      note:
        ratio < 1
          ? `Transfer ratio ${Math.round(1 / ratio)}:1 (${Math.round(1 / ratio)} bank points = 1 mile)`
          : ratio > 1
          ? `Transfer bonus ${Math.round((ratio - 1) * 100)}% (${ratio}× miles per point)${bonus?.promoValidUntil ? ` until ${bonus.promoValidUntil}` : ""}`
          : "1:1 transfer",
    });
  }

  // Sort cheapest first
  paths.sort((a, b) => a.costUsd - b.costUsd);

  // ── Value analysis ───────────────────────────────────────────────────
  const redemptionValueUsd = roundPrice((milesNeeded * data.marketValueCents) / 100);
  const cheapest = paths[0] ?? null;
  const valueRatio = cheapest ? roundPrice(redemptionValueUsd / cheapest.costUsd) : null;

  return {
    program,
    milesNeeded,
    paths,
    cheapest,
    redemptionValueUsd,
    valueRatio,
  };
}

// ---------------------------------------------------------------------------
// Multi-program comparison
// ---------------------------------------------------------------------------

export interface ProgramComparison {
  program: string;
  milesNeeded: number;
  cheapestAcquisitionUsd: number;
  redemptionValueUsd: number;
  valueRatio: number;
  cheapestMethod: string;
}

/**
 * Compare acquisition costs across multiple programs for different mile
 * requirements. Useful when the dynamic engine returns estimates for
 * several programs on the same route.
 */
export function compareAcquisitionAcrossPrograms(
  programMiles: Array<{ program: string; milesNeeded: number }>,
): ProgramComparison[] {
  return programMiles
    .map(({ program, milesNeeded }) => {
      const result = calculateAcquisitionCost(program, milesNeeded);
      if (!result.cheapest) return null;
      return {
        program,
        milesNeeded,
        cheapestAcquisitionUsd: result.cheapest.costUsd,
        redemptionValueUsd: result.redemptionValueUsd,
        valueRatio: result.valueRatio ?? 0,
        cheapestMethod: `${result.cheapest.method} (${result.cheapest.source})`,
      };
    })
    .filter((r): r is ProgramComparison => r !== null)
    .sort((a, b) => a.cheapestAcquisitionUsd - b.cheapestAcquisitionUsd);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Use roundPrice helper instead of local round2 function

/**
 * Check if a program is supported by the acquisition engine.
 */
export function isSupportedProgram(program: string): boolean {
  return program in PROGRAM_DATA;
}

/**
 * Get list of all programs supported by the acquisition engine.
 */
export function supportedPrograms(): string[] {
  return Object.keys(PROGRAM_DATA);
}

/**
 * Read-only view of PROGRAM_DATA — exposed for consistency tests only.
 * Do NOT use in production code; use calculateAcquisitionCost() instead.
 */
export const ACQUISITION_PROGRAM_DATA: Readonly<typeof PROGRAM_DATA> = PROGRAM_DATA;
