export const ALLIANCES: Record<string, string> = {
  // SkyTeam
  "Air France": "SkyTeam",
  "KLM": "SkyTeam",
  "Delta": "SkyTeam",
  "Korean Air": "SkyTeam",
  "China Southern": "Independent",   // left SkyTeam 2020-01-01
  "China Eastern":  "SkyTeam",    // IATA: MU
  "Saudia":         "SkyTeam",    // IATA: SV
  "Aeromexico": "SkyTeam",
  "Air Europa": "SkyTeam",
  "ITA Airways": "Star Alliance",   // joined Star Alliance 2026-04-01 (was SkyTeam)
  "Kenya Airways": "SkyTeam",
  "ASKY Airlines": "SkyTeam",
  // SkyTeam subsidiaries / affiliates — must be mapped to prevent zone-fallback
  "Transavia France": "SkyTeam",   // Air France-KLM group subsidiary (IATA: TO)
  "Transavia": "SkyTeam",          // KLM group subsidiary (IATA: HV)
  "HOP! Air France": "SkyTeam",    // Air France regional brand (IATA: A5)
  "Tarom": "SkyTeam",              // Romanian SkyTeam member
  "Vietnam Airlines": "SkyTeam",   // Full SkyTeam member
  "XiamenAir": "SkyTeam",         // China Southern affiliate
  "Xiamen Air": "SkyTeam",        // spelling returned by iataToAirline (IATA: MF)
  // Star Alliance
  "Lufthansa": "Star Alliance",
  "United": "Star Alliance",
  "Air Canada": "Star Alliance",
  "Singapore Airlines": "Star Alliance",
  "Turkish Airlines": "Star Alliance",
  "Ethiopian Airlines": "Star Alliance",
  "South African Airways": "Star Alliance",
  "Swiss": "Star Alliance",
  "Swiss International Air Lines": "Star Alliance", // alias used by PROGRAM_TO_AIRLINE
  "EgyptAir": "Star Alliance",
  "TAP Air Portugal": "Star Alliance",
  // Star Alliance affiliates / partners
  "Brussels Airlines": "Star Alliance",  // Lufthansa Group
  "Austrian Airlines": "Star Alliance",  // Lufthansa Group
  "Eurowings": "Star Alliance",          // Lufthansa Group
  "Croatia Airlines": "Star Alliance",
  "Adria Airways": "Star Alliance",
  "Aegean Airlines": "Star Alliance",
  "LOT Polish Airlines": "Star Alliance",
  "SAS": "SkyTeam",                // joined SkyTeam 2024-09
  "All Nippon Airways": "Star Alliance", // ANA — for ANA Mileage Club matching
  "Air India": "Star Alliance",          // IATA: AI — rejoined Star Alliance 2014
  "Avianca": "Star Alliance",            // for LifeMiles matching
  "TAM Airlines": "Star Alliance",       // LATAM affiliate
  "Air China":       "Star Alliance",    // IATA: CA
  "Thai Airways":    "Star Alliance",    // IATA: TG
  // Asiana (OZ) leaves Star Alliance on 2026-12-16: deliberately unmapped (unknown) around the switch.
  "EVA Air":         "Star Alliance",    // IATA: BR
  "Copa Airlines":   "Star Alliance",    // IATA: CM
  "Garuda Indonesia": "SkyTeam",         // IATA: GA
  // Oneworld
  "British Airways": "Oneworld",
  "American Airlines": "Oneworld",
  "Qatar Airways": "Oneworld",
  "Finnair": "Oneworld",
  "Iberia": "Oneworld",
  "Royal Air Maroc": "Oneworld",
  "Malaysia Airlines": "Oneworld",
  // Oneworld affiliates
  "Iberia Express": "Oneworld",          // Iberia subsidiary
  "Vueling": "Independent",             // IAG group, not an alliance member: Avios only (programEngine IAG_AVIOS_AIRLINES)
  "Level": "Independent",               // IAG group, not an alliance member: Avios only
  "Japan Airlines": "Oneworld",
  "Cathay Pacific": "Oneworld",
  "Qantas": "Oneworld",                   // added for QF → Qantas Frequent Flyer match
  "LATAM Airlines": "Oneworld",           // iataToAirline("LA") returns this name
  "SriLankan Airlines": "Oneworld",      // Associate member
  "Alaska Airlines": "Oneworld",         // Joined 2021
  // LATAM Group (Oneworld member since 2020)
  "LATAM Brasil":    "Oneworld",
  "LATAM Chile":     "Oneworld",
  "LATAM Argentina": "Oneworld",
  "LATAM Perú":      "Oneworld",
  "LATAM Colombia":  "Oneworld",
  "LATAM":           "Oneworld",           // generic IATA code catch-all
  "Royal Jordanian": "Oneworld",           // IATA: RJ
  // Independent
  "Virgin Atlantic": "SkyTeam",            // IATA: VS — joined SkyTeam 2023
  "Emirates": "Independent",
  "Etihad": "Independent",
  "Etihad Airways": "Independent",       // legacy alias — canonical name is "Etihad" (globalPrograms)
  "RwandAir": "Independent",
  "Air Senegal": "Independent",
  "Air Algérie": "Independent",
  "Tunisair": "Independent",
  "flydubai": "Independent",             // Emirates group
  "Air Arabia": "Independent",
  "Kuwait Airways": "Independent",       // IATA: KU — Gulf carrier, no Western alliance
  "Fiji Airways": "Oneworld",             // IATA: FJ — full oneworld member since 2025-04-01
  "Air Tahiti Nui": "Independent",        // IATA: TN — Pacific independent
  "Corsair": "Independent",               // IATA: SS — French charter/leisure, no alliance
  "Air Austral": "Independent",           // IATA: UU — La Réunion regional
  // Star Alliance additions — missing entries cause zone-fallback to run with no alliance guard,
  // letting cross-alliance programs (e.g. Delta SkyTeam) pass on Star Alliance–operated flights.
  "Starlux Airlines": "Independent",     // IATA: JX — in no global alliance (applying to oneworld)
  "Philippine Airlines": "Star Alliance", // IATA: PR — joined Star Alliance 2022
  // SkyTeam additions (only entries not already in the map above)
  "China Airlines": "SkyTeam",           // IATA: CI — Taiwan; SkyTeam member
  "Saudi Arabian Airlines": "SkyTeam",   // alias for "Saudia" (iataToAirline may return either)
};

// Carriers whose names were missing (so alliance checks could not judge them).
// Independent here means "no global alliance": bilateral partners exist but are not modelled.
Object.assign(ALLIANCES, {
  "Ajet": "Independent",
  "Pegasus Airlines": "Independent",
  "Wizz Air": "Independent",
  "Ryanair": "Independent",
  "Icelandair": "Independent",
  "Oman Air": "Oneworld",              // full oneworld member since 2025-06-30
  "Air New Zealand": "Star Alliance",
});

// Alliance by IATA code, for results that carry a raw code instead of a carrier name.
// Membership re-checked 2026-12-11 against alliance announcements; Starlux/Asiana deliberately not listed.
// Alliances change often (ITA, Asiana, Fiji, Oman moved in 2025-26): re-check at least twice a year.
const CODE_ALLIANCE: Record<string, string> = {};
const byAlliance: Record<string, string> = {
  "Star Alliance": "AC AI AV BR CA CM ET LH LO LX MS NH NZ OS SA SN SQ TG TK TP UA ZH A3 OU AZ",
  SkyTeam: "AF AM AR CI DL GA KE KL KQ ME MF MU SV SK UX VN VS RO",
  Oneworld: "AA AS AY BA CX IB JL MH QF QR RJ UL AT FJ WY",
};
for (const [alliance, codes] of Object.entries(byAlliance)) for (const c of codes.split(" ")) CODE_ALLIANCE[c] = alliance;

/** Alliance of a carrier given by name or by IATA code; undefined when unknown. */
export function allianceOf(nameOrCode: string): string | undefined {
  return ALLIANCES[nameOrCode] ?? CODE_ALLIANCE[nameOrCode.toUpperCase()];
}
