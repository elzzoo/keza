import type { SpecialFare } from "@/data/specialFares";

type Language = "fr" | "en";

export const fareConfidenceLabels = {
  fr: {
    official: "Confirmé sur le site de la compagnie",
    partial: "À confirmer auprès de la compagnie",
  },
  en: {
    official: "Confirmed on the airline’s website",
    partial: "Check with the airline",
  },
};

const fareLabels = {
  fr: {
    ageRange: (min: number, max: number) => `De ${min} à ${max} ans`,
    ageFrom: (min: number) => `À partir de ${min} ans`,
    ageTo: (max: number) => `Jusqu’à ${max} ans`,
    upTo: (pct: string) => `Jusqu’à ${pct}`,
    locale: "fr-FR",
  },
  en: {
    ageRange: (min: number, max: number) => `Ages ${min} to ${max}`,
    ageFrom: (min: number) => `Ages ${min} and up`,
    ageTo: (max: number) => `Ages ${max} and under`,
    upTo: (pct: string) => `Up to ${pct}`,
    locale: "en-GB",
  },
};

export function formatFareAge({ ageMin, ageMax }: Pick<SpecialFare, "ageMin" | "ageMax">, lang: Language) {
  const copy = fareLabels[lang];
  if (ageMin === null) return ageMax === null ? null : copy.ageTo(ageMax);
  return ageMax === null ? copy.ageFrom(ageMin) : copy.ageRange(ageMin, ageMax);
}

export function formatFareDiscount(pct: number, lang: Language) {
  const { locale, upTo } = fareLabels[lang];
  return upTo(new Intl.NumberFormat(locale, { style: "percent" }).format(pct / 100));
}

type FareTranslation = Pick<SpecialFare, "conditions"> &
  Partial<Pick<SpecialFare, "airline" | "name" | "extraBaggage">> & {
    discountScope?: string;
  };

export const fareTranslations: Partial<Record<string, Record<Language, FareTranslation>>> = {
  "af-jeune": {
    fr: {
      conditions: [
        "La carte Jeune est obligatoire (49 € par an). Présentez-la à l’aéroport.",
        "Cabine Économique uniquement, selon les disponibilités.",
        "Séjour minimum de 7 jours sur les vols long-courriers et de 3 jours (ou un week-end) en Europe.",
        "Réduction annoncée jusqu’à 30 % sur la base d’un tarif Standard.",
      ],
    },
    en: {
      name: "Youth Fare (Youth Pass)",
      extraBaggage: "One checked bag included",
      conditions: [
        "A Youth Pass is required (€49 per year). Present it at the airport.",
        "Economy cabin only, subject to availability.",
        "Minimum stay of 7 days on long-haul flights and 3 days (or a weekend) in Europe.",
        "Advertised discount of up to 30% based on a Standard fare.",
      ],
    },
  },
  "af-etudiant": {
    fr: {
      name: "Tarif Étudiant",
      conditions: [
        "Vous devez être inscrit dans un établissement d’enseignement supérieur.",
        "Présentez vos justificatifs d’identité et de statut à l’enregistrement ou à l’embarquement.",
        "Cabine Économique uniquement, selon les disponibilités.",
        "Séjour minimum de 7 jours sur les vols long-courriers et de 3 jours (ou un week-end) en Europe.",
        "Les frais d’annulation diffèrent selon les sources. Vérifiez-les lors de la réservation.",
      ],
    },
    en: {
      name: "Student Fare",
      conditions: [
        "You must be enrolled at a higher education institution.",
        "Show proof of identity and student status at check-in or boarding.",
        "Economy cabin only, subject to availability.",
        "Minimum stay of 7 days on long-haul flights and 3 days (or a weekend) in Europe.",
        "Cancellation fees vary across sources. Check them when booking.",
      ],
    },
  },
  "tk-student": {
    fr: {
      name: "Réduction sur les billets étudiants",
      discountScope: "sur les vols internationaux",
      conditions: [
        "Jusqu’à 15 % sur les vols internationaux (jusqu’à 20 % sur les vols intérieurs), hors taxes.",
        "Les classes promotionnelles (V, P, W, U, F, G) sont exclues.",
        "Vous devez être membre de Miles&Smiles. Les vols AJet et les vols opérés par les partenaires Star Alliance sont exclus.",
        "La tranche de 12 à 25 ans est confirmée pour les vols intérieurs. La limite d’âge pour les vols internationaux reste à confirmer.",
      ],
    },
    en: {
      discountScope: "on international flights",
      conditions: [
        "Up to 15% on international flights (up to 20% on domestic flights), excluding taxes.",
        "Promotional booking classes (V, P, W, U, F, G) are excluded.",
        "Miles&Smiles membership is required. AJet and flights operated by Star Alliance partners are excluded.",
        "Ages 12 to 25 are confirmed for domestic flights. The age limit for international flights remains unconfirmed.",
      ],
    },
  },
  "et-student-club": {
    fr: {
      conditions: [
        "Vous devez étudier à temps plein dans un lycée ou un établissement d’enseignement supérieur reconnu.",
        "10 % sur les vols internationaux en classe Économique.",
        "Inscrivez-vous avec le nom figurant sur votre passeport. L’adhésion est validée par e-mail.",
        "Les vols en partage de code et en interligne sont exclus. Le tarif n’est pas cumulable avec une autre promotion.",
        "L’adhésion prend fin à la fin de vos études.",
      ],
    },
    en: {
      conditions: [
        "You must study full-time at a recognized high school or higher education institution.",
        "10% off international flights in Economy.",
        "Register using the name on your passport. Membership is confirmed by email.",
        "Codeshare and interline flights are excluded. The fare cannot be combined with another promotion.",
        "Membership ends when you finish your studies.",
      ],
    },
  },
  "sn-student": {
    fr: {
      name: "Tarifs étudiants",
      extraBaggage: "La plupart des tarifs incluent deux bagages de 23 kg",
      conditions: [
        "Vous devez être inscrit ou admis dans l’enseignement supérieur. Il n’y a pas de limite d’âge supérieure.",
        "Une fois vérifié, votre statut est valable un an.",
        "Le tarif est indisponible si une autre compagnie opère un vol de l’itinéraire.",
        "Un seul étudiant par réservation. Aucune remise de groupe.",
      ],
    },
    en: {
      name: "Student Fares",
      extraBaggage: "Most fares include two 23 kg bags",
      conditions: [
        "You must be enrolled in or admitted to higher education. There is no upper age limit.",
        "Once verified, your status is valid for one year.",
        "The fare is unavailable if another airline operates a flight on the itinerary.",
        "One student per booking. No group discount applies.",
      ],
    },
  },
  "ek-student": {
    fr: {
      name: "Tarifs et avantages réservés aux étudiants",
      extraBaggage: "10 kg ou un bagage supplémentaire (hors États-Unis et Canada)",
      conditions: [
        "Vous devez étudier à temps plein. Votre vol aller doit avoir lieu avant la veille de vos 32 ans.",
        "Jusqu’à 10 % en classe Économique et 5 % en classe Économique Premium et en classe Affaires, hors taxes et surcharges.",
        "Seules certaines catégories de tarifs sont admissibles.",
      ],
    },
    en: {
      extraBaggage: "10 kg or one extra bag (excluding the United States and Canada)",
      conditions: [
        "You must study full-time. Your outbound flight must take place before the day preceding your 32nd birthday.",
        "Up to 10% in Economy and 5% in Premium Economy and Business, excluding taxes and surcharges.",
        "Only certain fare categories are eligible.",
      ],
    },
  },
  "qr-student-club": {
    fr: {
      extraBaggage: "Un bagage ou 10 kg supplémentaires (niveau Burgundy, selon l’itinéraire)",
      conditions: [
        "Les conditions officielles confirment que le bagage supplémentaire est réservé à l’étudiant.",
        "La tranche d’âge (environ 18 à 30 ans) et le pourcentage de réduction restent à confirmer. Les sites tiers se contredisent.",
        "Vérifiez ces conditions auprès de Qatar Airways avant d’acheter.",
      ],
    },
    en: {
      extraBaggage: "One extra bag or 10 kg (Burgundy tier, depending on the route)",
      conditions: [
        "The official terms confirm that the extra baggage allowance is for the student only.",
        "The age range (roughly 18 to 30) and discount percentage remain unconfirmed. Third-party sites disagree.",
        "Check these terms with Qatar Airways before buying.",
      ],
    },
  },
  "kq-kool-flyers": {
    fr: {
      extraBaggage: "Un bagage supplémentaire sur les vols opérés par Kenya Airways",
      conditions: [
        "Une carte d’étudiant valide ou une lettre d’admission est requise. L’inscription coûte 30 $ US, à payer une seule fois.",
        "Un parent ou tuteur peut bénéficier de conditions similaires s’il voyage avec l’étudiant et a été inscrit en même temps.",
        "Les billets sont vendus dans les agences Kenya Airways ou par des agents agréés. Ces conditions datent de 2021. Vérifiez-les auprès de la compagnie.",
      ],
    },
    en: {
      extraBaggage: "One extra bag on flights operated by Kenya Airways",
      conditions: [
        "A valid student ID or admission letter is required. A one-time registration fee of USD 30 applies.",
        "A parent or guardian may qualify for similar terms if they travel with the student and registered at the same time.",
        "Tickets are available through Kenya Airways offices or authorized agents. These terms date from 2021. Check them with the airline.",
      ],
    },
  },
  "xk-jeune": {
    fr: {
      name: "Tarif jeune",
      conditions: [
        "L’âge est calculé au moment du voyage.",
        "Le billet est valable un an. Selon le tarif, il est modifiable ou remboursable, avec ou sans frais.",
        "Le pourcentage de réduction n’est pas publié sur la page consultée. Confirmez-le auprès de la compagnie.",
      ],
    },
    en: {
      name: "Youth Fare",
      conditions: [
        "Age is calculated on the day of travel.",
        "The ticket is valid for one year. Depending on the fare, it can be changed or refunded, with or without fees.",
        "The discount percentage is not published on the page we read. Confirm it with the airline.",
      ],
    },
  },
  "xk-etudiant": {
    fr: {
      name: "Tarif étudiant",
      conditions: [
        "Présentez un justificatif de scolarité ou d’inscription dans l’enseignement supérieur à l’enregistrement, le jour du départ.",
        "L’âge est calculé au moment du voyage.",
        "Le pourcentage de réduction n’est pas publié sur la page consultée. Confirmez-le auprès de la compagnie.",
      ],
    },
    en: {
      name: "Student Fare",
      conditions: [
        "Show proof of enrolment in higher education at check-in on the day of departure.",
        "Age is calculated on the day of travel.",
        "The discount percentage is not published on the page we read. Confirm it with the airline.",
      ],
    },
  },
  "ram-flight-pass-student": {
    fr: {
      name: "RAM Flight Pass (tarif étudiant)",
      extraBaggage: "Bagage inclus",
      conditions: [
        "Forfait prépayé de 3 allers-retours, valable 12 mois. Réservez jusqu’à 30 jours avant le départ.",
        "Cabine Économique, séjour minimum de 3 jours.",
        "Le tarif étudiant est réservé au titulaire du compte. Les autres passagers paient le tarif normal.",
        "L’âge et la réduction ne sont pas précisés sur la page consultée. Confirmez-les auprès de la compagnie.",
      ],
    },
    en: {
      name: "RAM Flight Pass (student fare)",
      extraBaggage: "Baggage included",
      conditions: [
        "Prepaid pack of 3 round trips, valid for 12 months. Book up to 30 days before departure.",
        "Economy cabin, minimum stay of 3 days.",
        "The student fare applies to the account holder only. Other passengers pay the standard fare.",
        "Age and discount are not stated on the page we read. Confirm them with the airline.",
      ],
    },
  },
  "tu-etudiant": {
    fr: {
      name: "Tarif étudiant",
      conditions: [
        "D’après la presse tunisienne (mai 2026) : tarif permanent d’environ 30 % sur le tarif en vigueur, 32 kg de bagage et modifications gratuites. Non confirmé sur le site de la compagnie.",
        "Les promotions précédentes visaient les 18 à 30 ans avec justificatif. L’âge du tarif actuel est à confirmer.",
      ],
    },
    en: {
      name: "Student Fare",
      conditions: [
        "According to Tunisian press (May 2026): a permanent fare of about 30% off the prevailing fare, 32 kg of baggage and free changes. Not confirmed on the airline’s website.",
        "Earlier promotions targeted ages 18 to 30 with proof of status. The age for the current fare is unconfirmed.",
      ],
    },
  },
  "ah-jeune": {
    fr: {
      airline: "Air Algérie",
      conditions: [
        "Un justificatif est requis pour bénéficier de la réduction liée à votre statut.",
        "La réduction n’est pas cumulable avec les tarifs promotionnels.",
        "Le pourcentage n’est pas publié sur la page officielle. Renseignez-vous auprès de la compagnie ou d’une agence.",
      ],
    },
    en: {
      airline: "Air Algérie",
      name: "Youth Fare",
      conditions: [
        "Proof of eligibility is required for the status-based discount.",
        "The discount cannot be combined with promotional fares.",
        "The official page does not list a percentage. Ask the airline or a travel agency.",
      ],
    },
  },
};
