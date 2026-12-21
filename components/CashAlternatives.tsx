"use client";

import Link from "next/link";
import { nearbyAirports } from "@/lib/nearbyAirports";

const T = {
  fr: { title: "Pour payer moins en argent", note: "Pistes à tester, sans promesse de prix plus bas :", from: "Départ depuis", to: "Arrivée à", warn: "Billets séparés, correspondance à votre charge.", calc: "Calculer si le détour vaut le coup" },
  en: { title: "To pay less in cash", note: "Ideas to test, with no promise of a lower price:", from: "Depart from", to: "Arrive at", warn: "Separate tickets, connection at your own risk.", calc: "Work out if the detour is worth it" },
};

interface Props { from: string; to: string; lang: "fr" | "en" }

export function CashAlternatives({ from, to, lang }: Props) {
  const t = T[lang];
  const alts = [
    ...nearbyAirports(from).map((a) => ({ href: `/flights/${a}-${to}`, label: `${t.from} ${a} → ${to}` })),
    ...nearbyAirports(to).map((a) => ({ href: `/flights/${from}-${a}`, label: `${from} → ${t.to} ${a}` })),
  ];
  if (alts.length === 0) return null;
  return (
    <details className="rounded-xl border border-border bg-surface px-4 py-1 text-xs">
      <summary className="cursor-pointer font-semibold text-muted min-h-[44px] flex items-center">▸ {t.title}</summary>
      <p className="text-muted">{t.note}</p>
      <ul className="mt-2 mb-2 flex flex-wrap gap-2">
        {alts.map((a) => (
          <li key={a.href}>
            <Link href={a.href} className="inline-flex min-h-[44px] items-center rounded-lg border border-border px-3 text-fg hover:bg-bg">{a.label}</Link>
          </li>
        ))}
      </ul>
      <p className="text-muted">{t.warn}</p>
      <Link href={lang === "en" ? "/en/savings-tools#positioning" : "/astuces#positioning"} className="inline-flex min-h-[44px] items-center font-semibold text-fg underline">{t.calc}</Link>
    </details>
  );
}
