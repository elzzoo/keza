/**
 * Global Loyalty Programs — comprehensive catalogue of major frequent-flyer
 * programs worldwide with acquisition costs, market values, and transfer
 * partner mappings.
 *
 * Data reflects 2025-2026 published rates and typical sale pricing.
 */

import type { LoyaltyProgram } from "./types";

// ---------------------------------------------------------------------------
// Programs
// ---------------------------------------------------------------------------

export const GLOBAL_PROGRAMS: LoyaltyProgram[] = [
  // ── SkyTeam ──────────────────────────────────────────────────────────
  {
    name: "Flying Blue",
    airlineCode: "AF",
    airline: "Air France",
    alliance: "SkyTeam",
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.45, // canonical: matches milesPrices.ts
    taxProfile: "medium",
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Chase Ultimate Rewards",
      "Citi ThankYou",
      "Capital One Miles",
      "Bilt Rewards",
      "Marriott Bonvoy",  // 3:1 ratio — consistent with transferBonuses.ts
    ],
    accessibilityScore: 1,
  },
  {
    name: "Delta SkyMiles",
    airlineCode: "DL",
    airline: "Delta",
    alliance: "SkyTeam",
    purchaseMileCostPer1000: 35,
    marketValueCents: 1.2, // canonical: matches milesPrices.ts (was 1.1)
    taxProfile: "low",
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "Korean Air SKYPASS",
    airlineCode: "KE",
    airline: "Korean Air",
    alliance: "SkyTeam",
    purchaseMileCostPer1000: 33,
    marketValueCents: 1.6, // canonical: matches milesPrices.ts (was 1.5)
    taxProfile: "low",
    transferPartnersFrom: [
      "Chase Ultimate Rewards",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "Aeromexico Club Premier",
    airlineCode: "AM",
    airline: "Aeromexico",
    alliance: "SkyTeam",
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.0,
    taxProfile: "low",
    transferPartnersFrom: [
      "Amex Membership Rewards",  // Amex MR → Aeromexico Club Premier confirmed 1:1
      "Marriott Bonvoy",          // 3:1 ratio
      // Capital One removed — Aeromexico not a current Capital One transfer partner
    ],
    accessibilityScore: 2,
  },
  {
    name: "Garuda GarudaMiles",
    airlineCode: "GA",
    airline: "Garuda Indonesia",
    alliance: "Star Alliance", // corrected: rejoined Star Alliance (left SkyTeam 2014)
    purchaseMileCostPer1000: null,
    marketValueCents: 1.0,   // raised: 0.8→1.0
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "Vietnam Airlines Lotusmiles",
    airlineCode: "VN",
    airline: "Vietnam Airlines",
    alliance: "SkyTeam",
    purchaseMileCostPer1000: null,
    marketValueCents: 0.9,
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "Saudia Alfursan",
    airlineCode: "SV",
    airline: "Saudia",
    alliance: "SkyTeam",
    purchaseMileCostPer1000: null,
    marketValueCents: 0.8,
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },

  // ── Star Alliance ────────────────────────────────────────────────────
  {
    name: "Turkish Miles&Smiles",
    airlineCode: "TK",
    airline: "Turkish Airlines",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,  // not directly purchasable
    marketValueCents: 1.1, // canonical: matches milesPrices.ts (was 1.5)
    taxProfile: "low",
    transferPartnersFrom: [
      "Citi ThankYou",
      "Capital One Miles",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "Air Canada Aeroplan",
    airlineCode: "AC",
    airline: "Air Canada",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.4, // canonical: matches milesPrices.ts (was 1.5)
    taxProfile: "low",
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Chase Ultimate Rewards",
      "Capital One Miles",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "United MileagePlus",
    airlineCode: "UA",
    airline: "United",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: 22,
    marketValueCents: 1.2, // canonical: matches milesPrices.ts (was 1.2)
    taxProfile: "low",
    transferPartnersFrom: [
      "Chase Ultimate Rewards",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "ANA Mileage Club",
    airlineCode: "NH",
    airline: "All Nippon Airways",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,  // only via transfer partners
    marketValueCents: 1.3, // canonical: matches milesPrices.ts (was 1.5)
    taxProfile: "low",
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "Singapore KrisFlyer",
    airlineCode: "SQ",
    airline: "Singapore Airlines",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: 35,
    marketValueCents: 1.25, // canonical: raised 1.4→1.6 (matches milesPrices.ts; consensus 1.5–2.0¢)
    taxProfile: "low",
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Chase Ultimate Rewards",
      "Citi ThankYou",
      "Capital One Miles",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "LifeMiles",
    airlineCode: "AV",
    airline: "Avianca",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: 15,   // frequent sales, best value
    marketValueCents: 1.65,
    taxProfile: "low",
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Capital One Miles",
      "Citi ThankYou",
      "Marriott Bonvoy",
      "Brex Rewards",
      // Bilt removed — Bilt Rewards does NOT transfer to LifeMiles (not in Bilt's partner list)
    ],
    accessibilityScore: 1,
  },
  {
    name: "Ethiopian ShebaMiles",
    airlineCode: "ET",
    airline: "Ethiopian Airlines",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.2, // canonical: matches milesPrices.ts (was 1.0)
    taxProfile: "low",
    transferPartnersFrom: [
      "Amex Membership Rewards",  // Amex MR → Ethiopian ShebaMiles is in transferBonuses.ts
      "Marriott Bonvoy",
    ],
    accessibilityScore: 2,
  },
  {
    name: "Lufthansa Miles & More",
    airlineCode: "LH",
    airline: "Lufthansa",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: 35,
    marketValueCents: 1.3, // canonical: matches milesPrices.ts (was 1.0)
    taxProfile: "high",
    transferPartnersFrom: [
      "Marriott Bonvoy",
    ],
    accessibilityScore: 2,
  },
  {
    name: "Thai Royal Orchid Plus",
    airlineCode: "TG",
    airline: "Thai Airways",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.1,
    taxProfile: "medium",
    transferPartnersFrom: [
      "Marriott Bonvoy",  // 3:1 ratio
      // Amex MR removed — Amex US does NOT transfer to Thai Royal Orchid Plus
    ],
    accessibilityScore: 2,
  },
  {
    name: "COPA ConnectMiles",
    airlineCode: "CM",
    airline: "Copa Airlines",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.0,
    taxProfile: "low",
    // No transfer partners — Marriott→COPA was causing COPA to appear on SIN→LAX,
    // DXB→JFK, MAD→BCN and other routes where COPA has no operational relevance.
    transferPartnersFrom: [],
    // accessibilityScore: 3 — COPA is only relevant for Panama/Americas hub routes.
    // Lower score prevents it from outranking KrisFlyer, Emirates, Flying Blue, etc.
    accessibilityScore: 3,
  },
  {
    name: "Asiana Airlines Club",
    airlineCode: "OZ",
    airline: "Asiana Airlines",
    // Left Star Alliance on 2026-12-16 (lib/alliances.ts): own flights only until its next alliance is confirmed.
    alliance: "Independent",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.2,
    taxProfile: "low",
    transferPartnersFrom: [
      "Marriott Bonvoy",
    ],
    accessibilityScore: 2,
  },
  {
    name: "EgyptAir Plus",
    airlineCode: "MS",
    airline: "EgyptAir",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.0,   // raised: 0.8→1.0 — reflects true acquisition difficulty
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "South African Voyager",
    airlineCode: "SA",
    airline: "South African Airways",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.1,   // raised: 0.7→1.1 — no transfer partners, hard to acquire
    taxProfile: "medium",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "EVA Air Points",
    airlineCode: "BR",
    airline: "EVA Air",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.2,
    taxProfile: "low",
    transferPartnersFrom: [
      "Marriott Bonvoy",
    ],
    accessibilityScore: 2,
  },

  // ── P5 Task 2.1: 10 European Programs (Star Alliance) ──────────────────
  {
    name: "Swiss Miles",
    airlineCode: "LX",
    airline: "Swiss International Air Lines",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: 28,
    marketValueCents: 1.2,
    taxProfile: "medium",
    transferPartnersFrom: [],
    accessibilityScore: 2,
  },
  {
    name: "TAP Air Portugal Miles",
    airlineCode: "TP",
    airline: "TAP Air Portugal",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.1,
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 2,
  },
  {
    name: "LOT Polish Airlines Frequent Flyer",
    airlineCode: "LO",
    airline: "LOT Polish Airlines",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.0,
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 2,
  },
  {
    name: "SAS EuroBonus",
    airlineCode: "SK",
    airline: "SAS",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.1,
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 2,
  },

  // ── Oneworld ─────────────────────────────────────────────────────────
  {
    name: "British Airways Avios",
    airlineCode: "BA",
    airline: "British Airways",
    alliance: "Oneworld",
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.35, // canonical: matches milesPrices.ts (was 1.3)
    taxProfile: "high",   // notorious fuel surcharges on BA metal
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Chase Ultimate Rewards",
      "Capital One Miles",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "Qatar Privilege Club",
    airlineCode: "QR",
    airline: "Qatar Airways",
    alliance: "Oneworld",
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.25,
    taxProfile: "medium",
    transferPartnersFrom: [
      "Citi ThankYou",
      "Capital One Miles",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "Cathay Pacific Asia Miles",
    airlineCode: "CX",
    airline: "Cathay Pacific",
    alliance: "Oneworld",
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.3,
    taxProfile: "medium",
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Citi ThankYou",
      "Capital One Miles",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "AAdvantage",
    airlineCode: "AA",
    airline: "American Airlines",
    alliance: "Oneworld",
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.45,
    taxProfile: "low",
    transferPartnersFrom: [
      "Marriott Bonvoy",
      "Bilt Rewards",  // matches milesAcquisition.ts
    ],
    accessibilityScore: 2,
  },
  {
    name: "Iberia Avios Plus",
    airlineCode: "IB",
    airline: "Iberia",
    alliance: "Oneworld",
    purchaseMileCostPer1000: 22,
    marketValueCents: 1.35, // canonical: matches milesPrices.ts (was 1.3)
    taxProfile: "low",   // much lower surcharges than BA
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Chase Ultimate Rewards",
      "Capital One Miles",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "LATAM Pass",
    airlineCode: "LA",
    airline: "LATAM Brasil",
    alliance: "Oneworld",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.3,
    taxProfile: "low",
    transferPartnersFrom: [],
    isBookable: true,
    accessibilityScore: 2,
  },
  {
    name: "Alaska Mileage Plan",
    airlineCode: "AS",
    airline: "Alaska Airlines",
    alliance: "Oneworld",
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.6,
    taxProfile: "low",
    transferPartnersFrom: [
      "Marriott Bonvoy",
      "Bilt Rewards",
    ],
    accessibilityScore: 2,
  },
  {
    name: "Qantas Frequent Flyer",
    airlineCode: "QF",
    airline: "Qantas",
    alliance: "Oneworld",
    purchaseMileCostPer1000: 28,
    marketValueCents: 1.25,
    taxProfile: "high",
    transferPartnersFrom: [
      "Marriott Bonvoy",  // 3:1 ratio
      // Amex MR removed — Amex US does NOT transfer to Qantas (only Amex Australia does)
    ],
    accessibilityScore: 2,
  },
  {
    name: "Japan Airlines Mileage Bank",
    airlineCode: "JL",
    airline: "Japan Airlines",
    alliance: "Oneworld",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.3,
    taxProfile: "low",
    transferPartnersFrom: [
      "Marriott Bonvoy",
    ],
    accessibilityScore: 2,
  },
  {
    name: "Malaysia Airlines Enrich",
    airlineCode: "MH",
    airline: "Malaysia Airlines",
    alliance: "Oneworld",
    purchaseMileCostPer1000: 28,
    marketValueCents: 1.0,
    taxProfile: "medium",
    // No transfer partners — Marriott→Enrich was causing Enrich to appear on every
    // route globally (DSS→CDG, SIN→LAX, etc.) where MH doesn't even operate.
    transferPartnersFrom: [],
    // accessibilityScore: 3 — only relevant on KUL hub routes; should not surface
    // as "best program" on routes Malaysia Airlines doesn't operate.
    accessibilityScore: 3,
  },
  {
    name: "Royal Jordanian Royal Plus",
    airlineCode: "RJ",
    airline: "Royal Jordanian",
    alliance: "Oneworld",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.0,   // raised: 0.8→1.0
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "SriLankan FlySmiLes",
    airlineCode: "UL",
    airline: "SriLankan Airlines",
    alliance: "Oneworld",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.0,   // raised: 0.7→1.0
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "Finnair Plus",
    airlineCode: "AY",
    airline: "Finnair",
    alliance: "Oneworld",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.0,
    taxProfile: "medium",
    transferPartnersFrom: [
      "Marriott Bonvoy",
    ],
    accessibilityScore: 2,
  },
  {
    // Required: referenced in 5 routeMeta.ts entries (DSS-CMN, LOS-CMN, CMN-CDG, etc.)
    name: "Royal Air Maroc Safar Flyer",
    airlineCode: "AT",
    airline: "Royal Air Maroc",
    alliance: "Oneworld", // RAM joined Oneworld February 2020
    purchaseMileCostPer1000: null,
    marketValueCents: 1.0,
    taxProfile: "low",
    transferPartnersFrom: [], // No credit card transfer partners currently in transferBonuses.ts
    accessibilityScore: 3,
  },

  // ── Independent ──────────────────────────────────────────────────────
  {
    name: "Emirates Skywards",
    airlineCode: "EK",
    airline: "Emirates",
    alliance: "Independent",
    purchaseMileCostPer1000: 30,
    marketValueCents: 1.0, // canonical: matches milesPrices.ts (was 1.0)
    taxProfile: "medium",
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Chase Ultimate Rewards",
      "Capital One Miles",
      "Citi ThankYou",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "Etihad Guest",
    airlineCode: "EY",
    airline: "Etihad",
    alliance: "Independent",
    purchaseMileCostPer1000: 28,
    marketValueCents: 1.1, // canonical: matches milesPrices.ts (was 1.2)
    taxProfile: "medium",
    transferPartnersFrom: [
      "Marriott Bonvoy",   // Amex MR, Citi TY, Cap One transfers to Etihad Guest were discontinued
    ],
    accessibilityScore: 1,
  },
  {
    name: "Virgin Atlantic Flying Club",
    airlineCode: "VS",
    airline: "Virgin Atlantic",
    alliance: "Independent",
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.5, // canonical: matches milesPrices.ts (was 1.4)
    taxProfile: "medium",
    transferPartnersFrom: [
      "Amex Membership Rewards",
      "Chase Ultimate Rewards",
      "Capital One Miles",
      "Citi ThankYou",
      "Bilt Rewards",
      "Marriott Bonvoy",
    ],
    accessibilityScore: 1,
  },
  {
    name: "JetBlue TrueBlue",
    airlineCode: "B6",
    airline: "JetBlue Airways",
    alliance: "Independent",
    purchaseMileCostPer1000: 19,
    marketValueCents: 1.3,
    taxProfile: "low",
    transferPartnersFrom: [
      "Chase Ultimate Rewards",  // Chase UR → JetBlue 1:1 confirmed
      // Amex removed — Amex MR does NOT transfer to JetBlue TrueBlue
    ],
    accessibilityScore: 2,
  },
  {
    name: "Southwest Rapid Rewards",
    airlineCode: "WN",
    airline: "Southwest Airlines",
    alliance: "Independent",
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.4,
    taxProfile: "low",
    transferPartnersFrom: [
      "Chase Ultimate Rewards",
      "Marriott Bonvoy",
    ],
    isBookable: false,
    accessibilityScore: 2,
  },
  {
    name: "Hawaiian Airlines HawaiianMiles",
    airlineCode: "HA",
    airline: "Hawaiian Airlines",
    alliance: "Independent",
    purchaseMileCostPer1000: 25,
    marketValueCents: 1.0,
    taxProfile: "low",
    transferPartnersFrom: [
      "Marriott Bonvoy",  // 3:1 ratio
      // Amex removed — Amex MR does NOT transfer to HawaiianMiles
    ],
    isBookable: false,
    accessibilityScore: 2,
  },
  {
    name: "Aeroflot Bonus",
    airlineCode: "SU",
    airline: "Aeroflot",
    alliance: "Independent",
    purchaseMileCostPer1000: null,
    marketValueCents: 0.5,
    taxProfile: "low",
    transferPartnersFrom: [],
    isBookable: false,
    accessibilityScore: 3,
  },
  {
    name: "China Southern Sky Pearl Club",
    airlineCode: "CZ",
    airline: "China Southern",
    alliance: "SkyTeam",
    purchaseMileCostPer1000: null,
    marketValueCents: 0.8,
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "China Eastern Eastern Miles",
    airlineCode: "MU",
    airline: "China Eastern",
    alliance: "SkyTeam",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.0,   // raised: 0.7→1.0
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "Air China PhoenixMiles",
    airlineCode: "CA",
    airline: "Air China",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,
    marketValueCents: 1.0,   // raised: 0.7→1.0
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "Hainan Fortune Wings Club",
    airlineCode: "HU",
    airline: "Hainan Airlines",
    alliance: "Independent",
    purchaseMileCostPer1000: null,
    marketValueCents: 0.6,
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
  {
    name: "IndiGo 6E Rewards",
    airlineCode: "6E",
    airline: "IndiGo",
    alliance: "Independent",
    purchaseMileCostPer1000: null,
    marketValueCents: 0.5,
    taxProfile: "low",
    transferPartnersFrom: [],
    isBookable: false,
    accessibilityScore: 3,
  },
  {
    name: "Air India Flying Returns",
    airlineCode: "AI",
    airline: "Air India",
    alliance: "Star Alliance",
    purchaseMileCostPer1000: null,
    marketValueCents: 0.6,
    taxProfile: "low",
    transferPartnersFrom: [],
    accessibilityScore: 3,
  },
];
