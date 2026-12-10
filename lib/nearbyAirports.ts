// lib/nearbyAirports.ts
// Airports serving the same metro area. Data, not logic: add a group to extend coverage.
// We never claim an alternative is cheaper; it is a prompt to run the comparison.
const GROUPS: string[][] = [
  ["CDG", "ORY", "BVA"], ["LHR", "LGW", "STN", "LTN", "LCY"], ["JFK", "EWR", "LGA"], ["LAX", "BUR", "SNA", "LGB"],
  ["SFO", "OAK", "SJC"], ["IAD", "DCA", "BWI"], ["ORD", "MDW"], ["MIA", "FLL"], ["YYZ", "YTZ"],
  ["MXP", "LIN", "BGY"], ["FCO", "CIA"], ["BCN", "GRO", "REU"], ["MAD"], ["AMS", "EIN"], ["BRU", "CRL"],
  ["FRA", "HHN"], ["IST", "SAW"], ["DXB", "SHJ", "DWC"], ["NRT", "HND"], ["ICN", "GMP"], ["PEK", "PKX"],
  ["BKK", "DMK"], ["KUL", "SZB"], ["SIN"], ["GRU", "CGH", "VCP"], ["GIG", "SDU"], ["EZE", "AEP"],
  ["CMN", "RAK"], ["DSS"], ["ABJ"], ["LOS"], ["ACC"], ["NBO"], ["JNB"],
];

export function nearbyAirports(code: string, max = 3): string[] {
  const c = code.toUpperCase();
  const g = GROUPS.find((x) => x.includes(c));
  return g ? g.filter((x) => x !== c).slice(0, max) : [];
}
