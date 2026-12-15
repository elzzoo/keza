"use client";

import Link from "next/link";
import { useId } from "react";
import { fareConfidenceLabels, fareTranslations, formatFareAge, formatFareDiscount } from "@/app/tarifs-speciaux/fareTranslations";
import type { FlightResult } from "@/lib/engine/types";
import { localizedPath } from "@/lib/localizedPath";
import { getStatusFareHints } from "@/lib/statusFareHints";

const texts = {
  fr: {
    title: "Tarifs jeunes et étudiants possibles sur cette recherche",
    ageUnknown: "Âge non précisé",
    saving: (discount: string, amount: string) => `${discount}, soit environ ${amount} sur le vol le moins cher de cette compagnie, hors taxes — estimation`,
    discountUnknown: "Réduction à confirmer auprès de la compagnie",
    conditions: "Voir les conditions",
    reminder: "Réservé aux profils éligibles (âge, statut étudiant). Conditions à vérifier chez la compagnie.",
  },
  en: {
    title: "Youth and student fares that may apply to this search",
    ageUnknown: "Age not specified",
    saving: (discount: string, amount: string) => `${discount}, or about ${amount} on this airline’s cheapest flight, excluding taxes — estimate`,
    discountUnknown: "Check the discount with the airline",
    conditions: "See terms",
    reminder: "Available to eligible travellers only (age, student status). Check the terms with the airline.",
  },
};

interface Props {
  results: FlightResult[];
  lang: "fr" | "en";
  fmt: (usd: number) => string;
}

export function StatusFareHints({ results, lang, fmt }: Props) {
  const headingId = useId();
  const hints = getStatusFareHints(results);
  if (hints.length === 0) return null;

  const copy = texts[lang];
  const conditionsPath = localizedPath("/tarifs-speciaux", lang);

  return (
    <section aria-labelledby={headingId} className="rounded-xl border border-border bg-surface px-4 py-3">
      <h2 id={headingId} className="text-sm font-semibold text-fg">{copy.title}</h2>
      <ul role="list" className="mt-3 divide-y divide-border">
        {hints.map(({ fare, estimatedSavingUsd }) => {
          const translation = fareTranslations[fare.id]?.[lang];
          const fareHeadingId = `${headingId}-${fare.id}`;

          return (
            <li key={fare.id} className="py-3 first:pt-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 id={fareHeadingId} className="text-sm font-semibold text-fg">
                  {translation?.airline ?? fare.airline} · {translation?.name ?? fare.name}
                </h3>
                <span className="rounded-full border border-border bg-surface-2 px-2.5 py-1 text-xs font-semibold text-fg">
                  {fareConfidenceLabels[lang][fare.confidence]}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">{formatFareAge(fare, lang) ?? copy.ageUnknown}</p>
              <p className="mt-1 text-sm text-muted">
                {estimatedSavingUsd === null || fare.maxDiscountPct === null
                  ? copy.discountUnknown
                  : copy.saving(formatFareDiscount(fare.maxDiscountPct, lang), fmt(estimatedSavingUsd))}
              </p>
              <Link
                href={conditionsPath}
                aria-describedby={fareHeadingId}
                className="mt-1 inline-block rounded-sm text-sm font-semibold text-fg underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
              >
                {copy.conditions}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-border pt-3 text-xs text-muted">{copy.reminder}</p>
    </section>
  );
}
