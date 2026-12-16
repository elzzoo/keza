"use client";

import { useId } from "react";
import { getDepartureTaxHint } from "@/lib/departureTaxHint";

const copy = {
  fr: {
    locale: "fr-FR",
    title: "Taxe publique de départ",
    origins: { GB: "du Royaume-Uni", DE: "d’Allemagne", FR: "de France" },
    estimate: (amount: string, origin: string) => `environ ${amount} au départ ${origin}, classe économique, déjà comprise dans le prix affiché.`,
    comparison: (amount: string, origin: string) => `À titre de comparaison, la taxe équivalente est d’environ ${amount} au départ ${origin}.`,
    partial: "(montant à confirmer)",
    officialSource: "Source officielle",
    partialSource: "Source (presse), à confirmer",
    verified: "Vérifié le",
    reminder: "Ces montants sont indicatifs ; le prix du billet reste celui affiché par la compagnie.",
  },
  en: {
    locale: "en-GB",
    title: "Public departure tax",
    origins: { GB: "from the United Kingdom", DE: "from Germany", FR: "from France" },
    estimate: (amount: string, origin: string) => `about ${amount} for departures ${origin}, in economy class, already included in the displayed price.`,
    comparison: (amount: string, origin: string) => `For comparison, the equivalent tax is about ${amount} for departures ${origin}.`,
    partial: "(amount to be confirmed)",
    officialSource: "Official source",
    partialSource: "Source (press), to be confirmed",
    verified: "Verified on",
    reminder: "These amounts are indicative. The ticket price is the price displayed by the airline.",
  },
};

interface Props {
  from: string;
  to: string;
  lang: "fr" | "en";
}

export function DepartureTaxHint({ from, to, lang }: Props) {
  const headingId = useId();
  const hint = getDepartureTaxHint(from, to);
  if (!hint) return null;

  const { alternatives } = hint;
  const t = copy[lang];
  const origins: Record<string, string> = t.origins;

  function formatAmount({ amount, currency, confidence }: typeof alternatives[number]) {
    const formatted = new Intl.NumberFormat(t.locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
    }).format(amount);
    return confidence === "partial" ? `${formatted} ${t.partial}` : formatted;
  }

  const date = new Intl.DateTimeFormat(t.locale, { dateStyle: "long", timeZone: "UTC" })
    .format(new Date(hint.verifiedAt));

  return (
    <section aria-labelledby={headingId} className="space-y-1 rounded-xl border border-border bg-surface px-4 py-3 text-xs text-muted">
      <h2 id={headingId} className="sr-only">{t.title}</h2>
      <p>
        <strong className="font-semibold text-fg">{t.title}</strong>
        {lang === "fr" ? " : " : ": "}{t.estimate(formatAmount(hint), origins[hint.country] ?? hint.country)}
      </p>
      {alternatives.map((alternative) => (
        <p key={alternative.country}>
          {t.comparison(formatAmount(alternative), origins[alternative.country] ?? alternative.country)}
        </p>
      ))}
      <p>{t.reminder}</p>
      <p className="flex flex-wrap gap-x-3 gap-y-1">
        <a
          href={hint.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-sm text-fg underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          {hint.confidence === "official" ? t.officialSource : t.partialSource}
        </a>
        <span>{t.verified} <time dateTime={hint.verifiedAt}>{date}</time></span>
      </p>
    </section>
  );
}
