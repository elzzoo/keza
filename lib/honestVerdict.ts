// lib/honestVerdict.ts
// Pure "cash or miles" decision with honest evidence levels.
// Rule: never recommend buying miles unless a prime seat was confirmed.

export type Evidence = "VERIFIED" | "ESTIMATED" | "UNKNOWN";

export type HonestVerdictKind =
  | "PAY_CASH"
  | "BUY_MILES_IF_AVAILABLE" // miles look cheaper but no seat confirmed: do NOT buy yet
  | "BOOK_WITH_MILES" // seat confirmed + miles cheaper
  | "VERIFY_FIRST"
  | "WAIT";

export interface VerdictInput {
  cashTotal: number; // all travellers, USD
  milesTotalCost?: number; // real cost of best miles option incl. taxes, USD
  milesProgram?: string;
  cashEvidence: Evidence;
  milesEvidence: Evidence;
  availability: Evidence; // VERIFIED only when the user saw a prime seat
  availabilityCheckedAt?: string; // ISO date
  seatsAvailable?: number; // seats seen; must cover every traveller
  promoValidUntil?: string; // ISO date of a running purchase/transfer bonus
  stops?: number;
  travellers?: number;
  now?: Date;
}

export interface HonestVerdict {
  kind: HonestVerdictKind;
  savingsUsd: number; // positive = miles cheaper (estimate unless evidence says otherwise)
  deadline?: string;
  risks: string[];
  toVerify: ToVerify[];
}

export type ToVerify =
  | { code: "CASH_NOT_LIVE" }
  | { code: "MILES_ESTIMATED" }
  | { code: "AWARD_SEAT"; program?: string };

const AVAILABILITY_TTL_DAYS = 2;

function isFresh(iso: string | undefined, now: Date): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  const age = now.getTime() - t;
  return Number.isFinite(t) && age >= 0 && age <= AVAILABILITY_TTL_DAYS * 86_400_000;
}

function activeDeadline(iso: string | undefined, now: Date): string | undefined {
  if (!iso) return undefined;
  const end = Date.parse(`${iso.slice(0, 10)}T23:59:59.999Z`);
  return Number.isFinite(end) && end >= now.getTime() ? iso.slice(0, 10) : undefined;
}

export function computeHonestVerdict(input: VerdictInput): HonestVerdict {
  const now = input.now ?? new Date();
  const risks: string[] = [];
  const toVerify: ToVerify[] = [];
  const deadline = activeDeadline(input.promoValidUntil, now);

  const hasMiles = input.milesTotalCost !== undefined && input.milesTotalCost > 0;
  const savingsUsd = hasMiles ? input.cashTotal - (input.milesTotalCost as number) : 0;

  if (input.cashEvidence !== "VERIFIED") toVerify.push({ code: "CASH_NOT_LIVE" });
  if (hasMiles && input.milesEvidence !== "VERIFIED") toVerify.push({ code: "MILES_ESTIMATED" });

  if (!hasMiles || savingsUsd <= 0) {
    return { kind: "PAY_CASH", savingsUsd: Math.min(savingsUsd, 0), risks, toVerify };
  }

  risks.push("Miles non remboursables une fois achetés ou transférés");
  if ((input.stops ?? 0) >= 2) risks.push("Itinéraire avec plusieurs escales");

  const seatsCoverGroup =
    input.seatsAvailable === undefined || input.travellers === undefined || input.seatsAvailable >= input.travellers;
  const seatConfirmed = input.availability === "VERIFIED" && isFresh(input.availabilityCheckedAt, now) && seatsCoverGroup;
  if (!seatConfirmed) {
    toVerify.push({ code: "AWARD_SEAT", program: input.milesProgram });
    risks.push("Places prime souvent rares ou absentes sur des mois entiers");
    // A deadline is an expiry, never a reason to buy without a seat.
    return {
      kind: input.availability === "UNKNOWN" ? "VERIFY_FIRST" : "BUY_MILES_IF_AVAILABLE",
      savingsUsd,
      deadline,
      risks,
      toVerify,
    };
  }

  return { kind: "BOOK_WITH_MILES", savingsUsd, deadline, risks, toVerify };
}
