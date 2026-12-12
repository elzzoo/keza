import { MILES_PRICES } from "@/data/milesPrices";

// The OLDEST entry date: the reference is only as fresh as its least reviewed program.
export function getOldestMilesReviewDate(): string | null {
  return MILES_PRICES.reduce<string | null>((max, record) => {
    if (!record.lastUpdated) return max;
    return !max || record.lastUpdated < max ? record.lastUpdated : max;
  }, null);
}

export function formatOldestMilesReview(lang: "fr" | "en"): string {
  const oldestReviewDate = getOldestMilesReviewDate();
  if (!oldestReviewDate) return "2026";

  return new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${oldestReviewDate}T00:00:00.000Z`));
}

export function formatOldestMilesReviewShort(lang: "fr" | "en"): string {
  const oldestReviewDate = getOldestMilesReviewDate();
  if (!oldestReviewDate) return "2026";

  return new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${oldestReviewDate}T00:00:00.000Z`));
}
