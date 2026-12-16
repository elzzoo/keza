// data/specialFares.ts
// Tarifs reserves a un statut (etudiant, jeune, senior...), que les comparateurs
// n'affichent pas. Chaque ligne porte une source et une date de verification.
//
// Regle : un chiffre n'est ecrit que s'il figure sur une page officielle de la
// compagnie. Sinon il reste a null et la confiance passe a "partial" (a confirmer
// aupres de la compagnie avant achat). Ne jamais deviner un pourcentage.

export type SpecialFareCategory = "student" | "youth" | "senior";

export type SpecialFareConfidence = "official" | "partial";

export interface SpecialFare {
  id: string;
  airline: string;
  /** Code IATA de la compagnie. */
  iata: string;
  category: SpecialFareCategory;
  /** Nom du dispositif tel que la compagnie le presente. */
  name: string;
  /** Age minimum et maximum (inclus). null = non precise ou sans limite. */
  ageMin: number | null;
  ageMax: number | null;
  /** Inscription dans l'enseignement requise. */
  requiresEnrollment: boolean;
  /** Reduction maximale annoncee, en pourcentage. null = non confirmee. */
  maxDiscountPct: number | null;
  /** Bagage supplementaire inclus, en clair. */
  extraBaggage: string | null;
  /** Conditions importantes a connaitre avant d'acheter. */
  conditions: string[];
  sourceUrl: string;
  /** Date ISO de la derniere lecture de la source. */
  verifiedAt: string;
  confidence: SpecialFareConfidence;
}

const VERIFIED = "2026-12-15";

export const SPECIAL_FARES: SpecialFare[] = [
  {
    id: "af-jeune",
    airline: "Air France",
    iata: "AF",
    category: "youth",
    name: "Tarif Jeune (carte Jeune)",
    ageMin: 12,
    ageMax: 24,
    requiresEnrollment: false,
    maxDiscountPct: 30,
    extraBaggage: "Un bagage en soute inclus",
    conditions: [
      "Carte Jeune obligatoire (49 € par an), a presenter a l'aeroport.",
      "Cabine Economique uniquement, selon disponibilite.",
      "Sejour minimum de 7 jours sur long-courrier, 3 jours (ou un week-end) en Europe.",
      "Reduction annoncee jusqu'a 30 % sur la base d'un tarif Standard.",
    ],
    sourceUrl: "https://wwws.airfrance.fr/information/offres/tarifs-jeune-etudiant",
    verifiedAt: VERIFIED,
    confidence: "official",
  },
  {
    id: "af-etudiant",
    airline: "Air France",
    iata: "AF",
    category: "student",
    name: "Tarif Etudiant",
    ageMin: 18,
    ageMax: 29,
    requiresEnrollment: true,
    maxDiscountPct: null,
    extraBaggage: null,
    conditions: [
      "Etre inscrit dans un etablissement d'enseignement superieur.",
      "Justificatifs d'identite et de statut presentes a l'enregistrement ou a l'embarquement.",
      "Cabine Economique uniquement, selon disponibilite.",
      "Sejour minimum de 7 jours sur long-courrier, 3 jours (ou un week-end) en Europe.",
      "Les frais d'annulation different selon les sources : verifier a la reservation.",
    ],
    sourceUrl: "https://wwws.airfrance.fr/information/offres/tarifs-jeune-etudiant",
    verifiedAt: VERIFIED,
    confidence: "partial",
  },
  {
    id: "tk-student",
    airline: "Turkish Airlines",
    iata: "TK",
    category: "student",
    name: "Student Airfare Discount",
    ageMin: null,
    ageMax: null,
    requiresEnrollment: true,
    maxDiscountPct: 15,
    extraBaggage: null,
    conditions: [
      "Jusqu'a 15 % sur l'international (jusqu'a 20 % sur le domestique), hors taxes.",
      "Pas sur les classes promotionnelles (V, P, W, U, F, G).",
      "Membre Miles&Smiles requis ; pas sur AJet ni sur les vols operes par les partenaires Star Alliance.",
      "Age 12 a 25 ans confirme pour le domestique ; limite d'age international non confirmee.",
    ],
    sourceUrl: "https://www.turkishairlines.com/en-us/student-flight-discount/",
    verifiedAt: VERIFIED,
    confidence: "partial",
  },
  {
    id: "et-student-club",
    airline: "Ethiopian Airlines",
    iata: "ET",
    category: "student",
    name: "Student Club",
    ageMin: 16,
    ageMax: 31,
    requiresEnrollment: true,
    maxDiscountPct: 10,
    extraBaggage: null,
    conditions: [
      "Etudes a temps plein dans un lycee ou un etablissement superieur reconnu.",
      "10 % sur les vols internationaux en classe Economique.",
      "Inscription obligatoire, nom identique au passeport ; adhesion validee par e-mail.",
      "Pas sur les vols en partage de code ni en interligne ; non cumulable avec une autre promotion.",
      "L'adhesion prend fin a la fin des etudes.",
    ],
    sourceUrl: "https://www.ethiopianairlines.com/bd/student-club-membership/terms-and-conditions",
    verifiedAt: VERIFIED,
    confidence: "official",
  },
  {
    id: "sn-student",
    airline: "Brussels Airlines",
    iata: "SN",
    category: "student",
    name: "Tarifs etudiants",
    ageMin: 16,
    ageMax: null,
    requiresEnrollment: true,
    maxDiscountPct: null,
    extraBaggage: "La plupart des tarifs incluent 2 x 23 kg",
    conditions: [
      "Etre inscrit (ou admis) dans l'enseignement superieur ; pas de limite d'age superieure.",
      "Statut verifie, valable un an.",
      "Pas propose si un vol de l'itineraire est opere par une autre compagnie.",
      "Un seul etudiant par reservation, pas de remise de groupe.",
    ],
    sourceUrl: "https://www.brusselsairlines.com/be/fr/local-page/student-fares",
    verifiedAt: VERIFIED,
    confidence: "official",
  },
  {
    id: "ek-student",
    airline: "Emirates",
    iata: "EK",
    category: "student",
    name: "Special fares and extras for students",
    ageMin: 16,
    ageMax: 31,
    requiresEnrollment: true,
    maxDiscountPct: 10,
    extraBaggage: "10 kg ou une piece supplementaire (hors Etats-Unis et Canada)",
    conditions: [
      "Etudiants a temps plein ; le vol aller doit etre effectue avant le jour precedant les 32 ans.",
      "Jusqu'a 10 % en Economique, 5 % en Premium Economy et Affaires, hors taxes et surcharges.",
      "Valable sur certaines categories de tarifs seulement.",
    ],
    sourceUrl: "https://www.emirates.com/us/english/special-offers/student-special-fares/",
    verifiedAt: VERIFIED,
    confidence: "official",
  },
  {
    id: "qr-student-club",
    airline: "Qatar Airways",
    iata: "QR",
    category: "student",
    name: "Student Club",
    ageMin: null,
    ageMax: null,
    requiresEnrollment: true,
    maxDiscountPct: null,
    extraBaggage: "Une piece ou 10 kg supplementaires (niveau Burgundy, selon la route)",
    conditions: [
      "Bagage supplementaire reserve a l'etudiant, confirme par les conditions officielles.",
      "Age (environ 18 a 30 ans) et pourcentage de reduction non confirmes : les sites tiers se contredisent.",
      "A confirmer aupres de Qatar Airways avant achat.",
    ],
    sourceUrl: "https://www.qatarairways.com/en/student-club/terms.html",
    verifiedAt: VERIFIED,
    confidence: "partial",
  },
  {
    id: "kq-kool-flyers",
    airline: "Kenya Airways",
    iata: "KQ",
    category: "student",
    name: "Kool Flyers",
    ageMin: 5,
    ageMax: 30,
    requiresEnrollment: true,
    maxDiscountPct: 30,
    extraBaggage: "Un bagage supplementaire sur les vols operes par Kenya Airways",
    conditions: [
      "Carte d'etudiant valide ou lettre d'admission ; inscription unique de 30 USD.",
      "Un parent ou tuteur peut beneficier de conditions similaires s'il voyage avec l'etudiant et a ete inscrit en meme temps.",
      "Billets via les agences Kenya Airways ou des agents agrees (conditions de 2021, a reverifier).",
    ],
    sourceUrl: "https://www.kenya-airways.com/en/plan/travel-services/kool-flyers-club/commercial-kool-flyers-terms-and-conditions/",
    verifiedAt: VERIFIED,
    confidence: "partial",
  },
  {
    id: "xk-jeune",
    airline: "Corsair",
    iata: "XK",
    category: "youth",
    name: "Tarif jeune",
    ageMin: 12,
    ageMax: 24,
    requiresEnrollment: false,
    maxDiscountPct: null,
    extraBaggage: null,
    conditions: [
      "Age calcule au moment du voyage.",
      "Billet valable un an, modifiable ou remboursable, avec ou sans frais selon le tarif.",
      "Pourcentage de reduction non publie sur la page consultee : a confirmer aupres de la compagnie.",
    ],
    sourceUrl: "https://www.flycorsair.com/en/information/your-booking/ticket-prices",
    verifiedAt: "2026-12-16",
    confidence: "partial",
  },
  {
    id: "xk-etudiant",
    airline: "Corsair",
    iata: "XK",
    category: "student",
    name: "Tarif etudiant",
    ageMin: 18,
    ageMax: 29,
    requiresEnrollment: true,
    maxDiscountPct: null,
    extraBaggage: null,
    conditions: [
      "Justificatif de scolarite ou d'inscription dans l'enseignement superieur, presente a l'enregistrement le jour du depart.",
      "Age calcule au moment du voyage.",
      "Pourcentage de reduction non publie sur la page consultee : a confirmer aupres de la compagnie.",
    ],
    sourceUrl: "https://www.flycorsair.com/en/information/your-booking/ticket-prices",
    verifiedAt: "2026-12-16",
    confidence: "partial",
  },
  {
    id: "ram-flight-pass-student",
    airline: "Royal Air Maroc",
    iata: "AT",
    category: "student",
    name: "RAM Flight Pass (tarif etudiant)",
    ageMin: null,
    ageMax: null,
    requiresEnrollment: true,
    maxDiscountPct: null,
    extraBaggage: "Bagage inclus",
    conditions: [
      "Forfait prepaye de 3 allers-retours valables 12 mois, a reserver jusqu'a 30 jours avant le depart.",
      "Cabine Economique, sejour minimum de 3 jours.",
      "Le tarif etudiant est reserve au titulaire du compte ; les autres passagers paient le tarif normal.",
      "Age et reduction non precises sur la page consultee : a confirmer aupres de la compagnie.",
    ],
    sourceUrl: "https://flightpass.royalairmaroc.com/",
    verifiedAt: "2026-12-16",
    confidence: "partial",
  },
  {
    id: "tu-etudiant",
    airline: "Tunisair",
    iata: "TU",
    category: "student",
    name: "Tarif etudiant",
    ageMin: null,
    ageMax: null,
    requiresEnrollment: true,
    maxDiscountPct: null,
    extraBaggage: null,
    conditions: [
      "Presse tunisienne (mai 2026) : tarif permanent, environ 30 % sur le tarif en vigueur, 32 kg de bagage, modifications gratuites. Non confirme sur le site de la compagnie.",
      "Les promotions precedentes visaient les 18 a 30 ans avec justificatif ; l'age du tarif actuel est a confirmer.",
    ],
    sourceUrl: "https://www.lapresse.tn/2026/05/06/tunisair-casse-les-prix-pour-les-familles-de-la-diaspora/",
    verifiedAt: "2026-12-16",
    confidence: "partial",
  },
  {
    id: "ah-jeune",
    airline: "Air Algerie",
    iata: "AH",
    category: "youth",
    name: "Tarif jeune",
    ageMin: 12,
    ageMax: 26,
    requiresEnrollment: false,
    maxDiscountPct: null,
    extraBaggage: null,
    conditions: [
      "Reduction typologique : justificatif requis.",
      "Non cumulable avec les tarifs promotionnels.",
      "Pourcentage non publie sur la page officielle : se renseigner aupres de la compagnie ou d'une agence.",
    ],
    sourceUrl: "https://new.airalgerie.dz/planifier-et-reserver/services-speciaux/les-reductions-tarifaires/",
    verifiedAt: VERIFIED,
    confidence: "partial",
  },
];

export interface SpecialFareProfile {
  age: number;
  /** Inscrit dans l'enseignement (etudiant) ? */
  isStudent: boolean;
}

/** Tarifs auxquels le profil donne droit, les mieux confirmes puis les plus genereux d'abord. */
export function getEligibleSpecialFares(
  profile: SpecialFareProfile,
  fares: readonly SpecialFare[] = SPECIAL_FARES,
): SpecialFare[] {
  const eligible = fares.filter((fare) => {
    if (fare.requiresEnrollment && !profile.isStudent) return false;
    if (fare.ageMin !== null && profile.age < fare.ageMin) return false;
    if (fare.ageMax !== null && profile.age > fare.ageMax) return false;
    return true;
  });
  return eligible.sort((a, b) => {
    if (a.confidence !== b.confidence) return a.confidence === "official" ? -1 : 1;
    return (b.maxDiscountPct ?? 0) - (a.maxDiscountPct ?? 0);
  });
}
