"use client";

import { useId, useState } from "react";
import type { FlightResult } from "@/lib/engine/types";
import { allianceOf } from "@/lib/alliances";
import { programCanBook } from "@/lib/alliancePrograms";
import { PROGRAM_TO_AIRLINE } from "@/lib/programEngine";
import { PROGRAMS_BY_NAME } from "@/lib/globalPrograms";
import { isMilesPurchase } from "@/lib/milesOption";

const labels = {
  fr: {
    title: "Tous les programmes et moyens de paiement",
    cash: "Tarif du billet",
    all: "Tous",
    alliance: "Alliance",
    balance: "Solde",
    enough: "Solde suffisant",
    taxes: "Taxes maximales (USD)",
    taxesLabel: "Taxes estimées",
    proof: "Niveau de preuve",
    chart: "Barème publié",
    estimate: "Estimation",
    purchase: "Prix d’achat non confirmé",
    direct: "Utilisation directe",
    partner: "Réservation via un partenaire",
    transfer: "Transfert de points",
    buy: "Achat de miles",
    points: "points",
    bonus: "Bonus",
    until: "jusqu’au",
    equivalent: "Coût équivalent estimé",
    availability: "Vérifiez la disponibilité des places prime auprès du programme.",
    empty: "Aucune option avec ces filtres.",
  },
  en: {
    title: "All programs and payment options",
    cash: "Cash fare",
    all: "All",
    alliance: "Alliance",
    balance: "Balance",
    enough: "Enough points or miles",
    taxes: "Maximum taxes (USD)",
    taxesLabel: "Estimated taxes",
    proof: "Evidence",
    chart: "Published award chart",
    estimate: "Estimate",
    purchase: "Unconfirmed purchase price",
    direct: "Direct redemption",
    partner: "Partner redemption",
    transfer: "Points transfer",
    buy: "Buy miles",
    points: "points",
    bonus: "Bonus",
    until: "until",
    equivalent: "Estimated equivalent cost",
    availability: "Check award availability with the loyalty program.",
    empty: "No options match these filters.",
  },
};

interface Props {
  flight: FlightResult;
  lang: "fr" | "en";
  formatPrice: (usd: number) => string;
  balances?: Record<string, number>;
  bankPoints?: Record<string, number>;
}

export function ItineraryPaymentOptions({ flight, lang, formatPrice, balances, bankPoints }: Props) {
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const open = openedAt !== null;
  const [alliance, setAlliance] = useState("");
  const [enough, setEnough] = useState(false);
  const [maxTaxes, setMaxTaxes] = useState("");
  const [proof, setProof] = useState("");
  const id = useId();
  const t = labels[lang];
  const options = flight.itineraryMilesOptions ?? flight.milesOptions ?? [];
  if (!options.length) return null;

  const carriers = [...flight.airlines, ...(flight.returnAirlines ?? [])];
  const rows = open ? options
    .filter((option) => option.totalMilesCost > 0 && programCanBook(option.program, carriers) &&
      (!option.promoValidUntil || Date.parse(`${option.promoValidUntil.slice(0, 10)}T23:59:59.999Z`) >= openedAt))
    .map((option) => {
      const purchase = isMilesPurchase(option);
      const transfer = option.type === "TRANSFER" && !purchase;
      return {
        option,
        alliance: allianceOf(PROGRAM_TO_AIRLINE[option.program] ?? PROGRAMS_BY_NAME[option.program]?.airline ?? ""),
        proof: purchase ? "purchase" as const : option.chartSource === "REAL" ? "chart" as const : "estimate" as const,
        method: purchase ? t.buy : transfer ? t.transfer : option.type === "DIRECT" ? t.direct : t.partner,
        via: purchase ? option.via?.replace(/^Achat /, "") : option.via,
        enough: !purchase && (transfer ? bankPoints?.[option.via ?? ""] ?? 0 : balances?.[option.program] ?? 0) >= option.milesRequired,
        transfer,
      };
    }) : [];
  const alliances = [...new Set(rows.flatMap((row) => row.alliance ? [row.alliance] : []))].sort();
  const filtered = rows.filter((row) =>
    (!alliance || row.alliance === alliance) &&
    (!enough || row.enough) &&
    (!maxTaxes || row.option.taxes <= Number(maxTaxes)) &&
    (!proof || row.proof === proof)
  );
  const number = new Intl.NumberFormat(lang);
  const date = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  return (
    <div className="border-t border-border px-5 py-3 text-xs">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpenedAt(open ? null : Date.now())} className="font-semibold text-primary underline">
        {t.title}
      </button>
      <div id={id} hidden={!open} className="mt-3 space-y-3">
        {open && (
          <>
            <p>{t.cash} · <strong>{formatPrice(flight.cashCost)}</strong></p>
            <p className="text-muted">{t.availability}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <label className="grid gap-1">
                {t.alliance}
                <select className="min-w-0 rounded border border-border bg-surface p-1" value={alliance} onChange={(event) => setAlliance(event.target.value)}>
                  <option value="">{t.all}</option>
                  {alliances.map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label className="grid gap-1">
                {t.balance}
                <select className="min-w-0 rounded border border-border bg-surface p-1" value={enough ? "enough" : ""} onChange={(event) => setEnough(event.target.value === "enough")}>
                  <option value="">{t.all}</option>
                  <option value="enough">{t.enough}</option>
                </select>
              </label>
              <label className="grid gap-1">
                {t.taxes}
                <input className="min-w-0 rounded border border-border bg-surface p-1" type="number" min={0} step="0.01" value={maxTaxes} onChange={(event) => setMaxTaxes(event.target.value)} />
              </label>
              <label className="grid gap-1">
                {t.proof}
                <select className="min-w-0 rounded border border-border bg-surface p-1" value={proof} onChange={(event) => setProof(event.target.value)}>
                  <option value="">{t.all}</option>
                  <option value="chart">{t.chart}</option>
                  <option value="estimate">{t.estimate}</option>
                  <option value="purchase">{t.purchase}</option>
                </select>
              </label>
            </div>
            {filtered.length === 0 ? <p role="status">{t.empty}</p> : (
              <ul className="divide-y divide-border">
                {filtered.map(({ option, alliance, proof, method, via, enough, transfer }) => (
                  <li key={JSON.stringify([option.program, option.type, option.via])} className="grid gap-1 py-2 sm:grid-cols-2">
                    <div>
                      <strong>{option.program}</strong>{alliance && <span> · {alliance}</span>}
                      <p>{method}{via && ` · ${via}`}</p>
                      <p>{t[proof]}{enough && ` · ${t.enough}`}</p>
                      {(option.promoApplied || option.promoBonusPct) && (
                        <p>
                          {t.bonus}{option.promoBonusPct ? ` +${option.promoBonusPct}%` : ""}
                          {option.promoValidUntil && ` ${t.until} ${date.format(new Date(`${option.promoValidUntil.slice(0, 10)}T00:00:00Z`))}`}
                        </p>
                      )}
                    </div>
                    <div>
                      <p>{number.format(option.milesRequired)} {transfer ? t.points : "miles"}{transfer && option.targetMilesRequired && ` → ${number.format(option.targetMilesRequired)} miles`}</p>
                      <p>{t.taxesLabel} · {formatPrice(option.taxes)}</p>
                      <p>{t.equivalent} · <strong>{formatPrice(option.totalMilesCost)}</strong></p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
