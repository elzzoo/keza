// Bilateral award partners: airlines a program's miles can be SPENT on outside its own alliance.
// Only what the program's own page listed on the date below; a missing program means "not checked".
export const AWARD_PARTNERS_CHECKED_AT = "2026-12-12";

export const AWARD_PARTNERS: Record<string, { source: string; airlines: string[] }> = {
  // SkyTeam members are covered by the alliance rule.
  "Flying Blue": {
    source: "https://www.flyingblue.com/en/spend/flights/rewards",
    airlines: ["Aircalin", "GOL", "Japan Airlines", "TAROM"],
  },
  "Etihad Guest": {
    source: "https://www.etihad.com/en-us/etihadguest/our-partners/airlines",
    airlines: [
      "Air New Zealand", "All Nippon Airways", "Asiana Airlines", "China Eastern", "Garuda Indonesia", "Hainan Airlines",
      "Hong Kong Airlines", "Malaysia Airlines", "Shanghai Airlines", "Starlux Airlines", "Vietnam Airlines", "Air Europa",
      "Air France", "Brussels Airlines", "KLM", "SAS", "Scandinavian Airlines", "TAP Air Portugal", "SriLankan Airlines", "El Al",
      "Ethiopian Airlines", "Gulf Air", "Oman Air", "Royal Air Maroc", "Saudia", "Saudi Arabian Airlines", "SK", "UL", "Air Canada", "American Airlines",
      "Azul", "JetBlue",
    ],
  },
  "Emirates Skywards": {
    source: "https://www.emirates.com/ae/english/skywards/partners/?partner=airlines",
    airlines: [
      "flydubai", "Aegean Airlines", "Air Canada", "Air Mauritius", "Azul", "Bangkok Airways", "Condor", "Copa Airlines",
      "easyJet", "Garuda Indonesia", "GOL", "Japan Airlines", "Jet2", "Jetstar", "Korean Air", "Malaysia Airlines",
      "Olympic Air", "Qantas", "South African Airways", "TAP Air Portugal", "United", "United Airlines", "A3",
    ],
  },
};
