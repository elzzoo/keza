import type { MilesPriceRecord } from "@/data/milesPrices";
import { isMilesReviewStale, MILES_REVIEW_MAX_AGE_DAYS } from "@/lib/milesFreshness";

export function MilesReviewDetails({ program, lang, asOfDate, className }: {
  program: MilesPriceRecord;
  lang: "fr" | "en";
  asOfDate?: string;
  className?: string;
}) {
  const fr = lang === "fr";

  return (
    <span className={className}>
      {fr ? "Valeur datée du" : "Value dated"} <time dateTime={program.lastUpdated}>{program.lastUpdated}</time>
      {isMilesReviewStale(program.lastUpdated, asOfDate) && (
        <span className="ml-2 font-semibold text-warning">{fr ? "Estimation ancienne" : "Older estimate"}</span>
      )}
      <span className="block">
        {program.source
          ? fr ? `Estimation publiée par ${program.source}` : `Estimate published by ${program.source}`
          : fr ? "Estimation interne" : "Internal estimate"}
      </span>
    </span>
  );
}

export function milesReviewThreshold(lang: "fr" | "en") {
  return lang === "fr"
    ? `Une estimation est signalée comme ancienne après ${MILES_REVIEW_MAX_AGE_DAYS} jours.`
    : `An estimate is flagged as older after ${MILES_REVIEW_MAX_AGE_DAYS} days.`;
}
