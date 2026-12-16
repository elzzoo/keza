// data/departureTaxes.ts
// Taxes de depart par pays (par passager, par vol au depart du pays).
// Sert a comparer deux aeroports de depart voisins : meme vol, taxe publique differente.
// Regle : un montant n'est ecrit que s'il vient d'une page officielle ; sinon confidence "partial".

export interface DepartureTax {
  country: string;
  name: string;
  currency: "EUR" | "GBP";
  /** Montant par passager, classe la plus basse, vol long-courrier (hors tarifs reduits locaux). */
  longHaulEconomy: number;
  /** Vol court/moyen-courrier vers l'Europe, classe la plus basse. null = non confirme. */
  europeEconomy: number | null;
  validFrom: string;
  sourceUrl: string;
  verifiedAt: string;
  confidence: "official" | "partial";
  note: string;
}

export const DEPARTURE_TAXES: DepartureTax[] = [
  {
    country: "GB",
    name: "Air Passenger Duty (APD)",
    currency: "GBP",
    longHaulEconomy: 106,
    europeEconomy: 15,
    validFrom: "2026-04-01",
    sourceUrl: "https://www.gov.uk/guidance/rates-and-allowances-for-air-passenger-duty",
    verifiedAt: "2026-12-16",
    confidence: "official",
    note: "Taux reduit, bande C (plus de 5 500 miles) ; bande A pour l'Europe. Hausse annoncee chaque 1er avril.",
  },
  {
    country: "DE",
    name: "Luftverkehrsteuer",
    currency: "EUR",
    longHaulEconomy: 59.43,
    europeEconomy: 13.03,
    validFrom: "2026-07-01",
    sourceUrl:
      "https://www.zoll.de/SharedDocs/Fachmeldungen/Aktuelle-Einzelmeldungen/2026/luftverkehrsteuer_aenderung_luftverkehrsteuersaetze_ab_20260701.html",
    verifiedAt: "2026-12-16",
    confidence: "official",
    note: "Troisieme classe de distance (destinations hors des deux premieres classes) ; premiere classe pour l'Europe.",
  },
  {
    country: "FR",
    name: "Taxe de solidarite sur les billets d'avion (TSBA)",
    currency: "EUR",
    longHaulEconomy: 40,
    europeEconomy: null,
    validFrom: "2026-03-01",
    sourceUrl: "https://www.lechotouristique.com/article/la-taxe-sur-les-billets-davion-tsba-finalement-adoptee-tous-les-details",
    verifiedAt: "2026-12-16",
    confidence: "partial",
    note: "Montant lu sur des sources de presse, pas sur le texte officiel ; une baisse sur certaines liaisons a ete annoncee. A confirmer.",
  },
];

export function getDepartureTax(country: string): DepartureTax | undefined {
  return DEPARTURE_TAXES.find((tax) => tax.country === country.toUpperCase());
}
