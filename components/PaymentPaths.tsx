"use client";

import { deferBrowserRead } from "@/lib/deferBrowserRead";
import { useEffect, useMemo, useState } from "react";
import { browserStore, clearSighting, readSighting, itinerarySightingKey, writeSighting, type SeatSighting } from "@/lib/awardSeenStore";
import { NO_ADJUST, normaliseAdjust, type BudgetAdjust } from "@/lib/budgetAdjust";
import { compareByFlight } from "@/lib/flightComparisons";
import { MILES_PRICES } from "@/data/milesPrices";
import { listAlliancePrograms } from "@/lib/alliancePrograms";
import { buildPaymentPaths, type PaymentPath } from "@/lib/paymentPaths";
import type { HonestVerdictKind, Evidence } from "@/lib/honestVerdict";
import { bookingDetails } from "@/lib/bookingDetails";
import type { FlightResult } from "@/lib/engine/types";

type Lang = "fr" | "en";

const T = {
  fr: {
    title: "Meilleures options de paiement",
    sub: "Du moins cher au plus cher. Les chiffres en miles sont des estimations.",
    verdict: {
      PAY_CASH: "Payez en argent",
      VERIFY_FIRST: "Vérifiez d'abord une place prime",
      BUY_MILES_IF_AVAILABLE: "Miles intéressants si une place est disponible",
      BOOK_WITH_MILES: "Place signalée, à revérifier avant de réserver",
      WAIT: "Attendez",
    } as Record<HonestVerdictKind, string>,
    saving: (s: string) => `Économie possible en miles : environ ${s} (estimée).`,
    noSeat: "Aucune place prime confirmée : vérifiez la disponibilité avant tout transfert ou achat de miles.",
    ev: { VERIFIED: "Vérifié", ESTIMATED: "Chiffre estimé", UNKNOWN: "Inconnu" } as Record<Evidence, string>,
    kind: { CASH: "Billet en argent", MILES_DIRECT: "Miles du programme", MILES_ALLIANCE: "Miles via l'alliance", MILES_TRANSFER: "Miles via transfert de points", MILES_PURCHASE: "Simulation d’achat de miles" } as Record<PaymentPath["kind"], string>,
    transferTotal: "Valeur des points et taxes",
    taxes: "Taxes",
    until: "jusqu'au",
    seat: "Place prime : à vérifier",
    toVerify: "Reste à vérifier",
    byFlightTitle: "Comparer vol par vol",
    byFlightNote: "Pour chaque vol : son prix en argent et la meilleure option miles qui peut le réserver (estimations, place prime à confirmer).",
    noMiles: "Aucune option miles compatible chiffrée",
    milesCheaper: (x: string) => `Écart estimé en faveur des miles : ${x}, si la place existe`,
    cashCheaper: (x: string) => `Écart estimé en faveur de l'argent : ${x}`,
    direct: "direct",
    stopsN: (n: number) => (n > 1 ? `${n} escales` : "1 escale"),
    allTitle: "Sélection de programmes pour le vol le moins cher",
    allNote: "Estimations issues de notre référentiel, aucune place prime n'est confirmée. Alliance :",
    allUnknown: "Alliance inconnue pour :",
    morePaths: (n: number) => (n > 1 ? `Voir ${n} autres moyens de payer` : "Voir 1 autre moyen de payer"),
    valuesDate: (d: string) => `Valeurs de miles du référentiel datées du ${d} : à revalider.`,
    buyUnsourced: "Prix d'achat des miles non sourcé ni daté : vérifiez-le sur le site du programme",
    flight: "Vol :",
    sameCash: "Même vol en argent :",
    adjTitle: "Ajuster mon budget (optionnel)",
    adjExtras: "Bagages et frais à ajouter au billet en argent (tous voyageurs)",
    adjFee: "Frais de carte ou de change à l'achat de miles (%)",
    adjNote: "Ces montants viennent de vous : ils sont ajoutés aux totaux ci-dessus pour cette recherche seulement.",
    hide: "Ne plus proposer",
    seatTitle: "Vous avez vu une place prime ?",
    seatHelp: "Vérifiez tous les vols, la cabine et le nombre de voyageurs sur le site du programme. Le signalement est conservé sur cet appareil pendant 2 jours.",
    seatReported: "Place prime signalée par vous",
    seatSave: "J'ai vu une place",
    seatClear: "Effacer",
    seatSeen: (n: number) => `Vous avez signalé ${n} place(s) prime.`,
    seatCount: "Nombre de places",
    verifyItem: { CASH_NOT_LIVE: "Prix en argent non confirmé en direct", MILES_ESTIMATED: "Coût en miles estimé (barème ou prix d'achat indicatif)", AWARD_SEAT: (p?: string) => `Place prime disponible aux dates exactes${p ? ` sur ${p}` : ""}` },
    deadline: (d: string) => `Promotion en cours jusqu'au ${d}. Ce n'est pas une raison d'acheter sans place disponible.`,
  },
  en: {
    title: "Best payment options",
    sub: "Cheapest first. Miles figures are estimates.",
    verdict: {
      PAY_CASH: "Pay cash",
      VERIFY_FIRST: "Check for an award seat first",
      BUY_MILES_IF_AVAILABLE: "Miles worth it if a seat is available",
      BOOK_WITH_MILES: "Award seat reported, recheck before booking",
      WAIT: "Wait",
    } as Record<HonestVerdictKind, string>,
    saving: (s: string) => `Possible saving with miles: about ${s} (estimated).`,
    noSeat: "No award seat confirmed: don't transfer or buy miles until you've seen one.",
    ev: { VERIFIED: "Verified", ESTIMATED: "Estimated figure", UNKNOWN: "Unknown" } as Record<Evidence, string>,
    kind: { CASH: "Cash ticket", MILES_DIRECT: "Program miles", MILES_ALLIANCE: "Miles via alliance", MILES_TRANSFER: "Miles via points transfer", MILES_PURCHASE: "Mile purchase estimate" } as Record<PaymentPath["kind"], string>,
    transferTotal: "Points value and taxes",
    taxes: "Taxes",
    until: "until",
    seat: "Award seat: to verify",
    toVerify: "Still to verify",
    byFlightTitle: "Compare flight by flight",
    byFlightNote: "For each flight: its cash fare and the best miles option that can book it (estimates, award seat to confirm).",
    noMiles: "No compatible miles option priced",
    milesCheaper: (x: string) => `Estimated gap in favour of miles: ${x}, if the seat exists`,
    cashCheaper: (x: string) => `Estimated gap in favour of cash: ${x}`,
    direct: "nonstop",
    stopsN: (n: number) => (n > 1 ? `${n} stops` : "1 stop"),
    allTitle: "Selected programs for the cheapest flight",
    allNote: "Estimates from our reference data: flight eligibility and the award seat still have to be confirmed with the program. Alliance:",
    allUnknown: "Alliance unknown for:",
    morePaths: (n: number) => (n > 1 ? `Show ${n} other ways to pay` : "Show 1 other way to pay"),
    valuesDate: (d: string) => `Mile values in our reference data date from ${d}: to be re-checked.`,
    buyUnsourced: "Mile purchase price is unsourced and undated: check it on the program's site",
    flight: "Flight:",
    sameCash: "Same flight in cash:",
    adjTitle: "Adjust my budget (optional)",
    adjExtras: "Bags and fees to add to the cash ticket (all travellers)",
    adjFee: "Card or FX fee when buying miles (%)",
    adjNote: "These amounts come from you: they are added to the totals above for this search only.",
    hide: "Never show",
    seatTitle: "Did you see an award seat?",
    seatHelp: "Check every flight, the cabin and the number of travellers with the program. Your report is stored on this device for 2 days.",
    seatReported: "Award seat reported by you",
    seatSave: "I saw a seat",
    seatClear: "Clear",
    seatSeen: (n: number) => `You reported ${n} award seat(s).`,
    seatCount: "Number of seats",
    verifyItem: { CASH_NOT_LIVE: "Cash price not confirmed live", MILES_ESTIMATED: "Miles cost is an estimate (chart or indicative purchase price)", AWARD_SEAT: (p?: string) => `Award seat available on the exact dates${p ? ` with ${p}` : ""}` },
    deadline: (d: string) => `Promotion running until ${d}. Not a reason to buy without an available seat.`,
  },
};

interface Props {
  results: FlightResult[];
  lang: Lang;
  fmt: (usd: number) => string;
  onExclude?: (airline: string) => void;
  /** Display currency for the budget inputs (defaults to USD). */
  unit?: { code: string; toUsd: (local: number) => number };
}

export function PaymentPaths({ results, lang, fmt, onExclude, unit }: Props) {
  const t = T[lang];
  const [sightings, setSightings] = useState<Record<string, SeatSighting | null>>({});
  const [seatInput, setSeatInput] = useState<{ key: string; seats: number }>();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  const [adjust, setAdjust] = useState<BudgetAdjust>(NO_ADJUST);
  const [extrasText, setExtrasText] = useState("");
  const code = unit?.code ?? "USD";
  const view = useMemo(
    () => buildPaymentPaths(results, now, (program, flight) => {
      const key = itinerarySightingKey(flight, program);
      return key ? sightings[key] ?? null : null;
    }, adjust),
    [results, sightings, now, adjust],
  );
  const byFlight = useMemo(() => compareByFlight(results, now, 5, adjust), [results, now, adjust]);
  const alliance = useMemo(() => listAlliancePrograms(results, now), [results, now]);
  // Oldest reference date among the programs actually shown; undated programs are not claimed.
  const valuesDate = view.paths
    .filter((p) => p.kind !== "CASH")
    .map((p) => MILES_PRICES.find((m) => p.label === m.program || p.label.startsWith(`${m.program} (`))?.lastUpdated)
    .filter((d): d is string => !!d)
    .sort()[0];
  const paths = view.paths.filter((p) => p.kind !== "MILES_PURCHASE");
  const purchase = view.paths.find((p) => p.kind === "MILES_PURCHASE");
  // What a traveller needs first: the cash ticket and the two cheapest miles paths.
  const keyPaths = new Set(
    [paths.find((p) => p.kind === "CASH"), ...paths.filter((p) => p.kind !== "CASH").slice(0, 2)].filter((p) => !!p),
  );
  const bestMiles = view.bestMiles;
  const key = bestMiles ? itinerarySightingKey(bestMiles.flight, bestMiles.program) : null;
  useEffect(() => deferBrowserRead(() => {
    if (key) {
      setSightings((s) => ({ ...s, [key]: readSighting(browserStore(), key) }));
    }
  }), [key]);

  const seatsInput = seatInput && seatInput.key === key ? seatInput.seats : bestMiles?.flight.passengers ?? 1;
  if (view.paths.length < 1 || !view.verdict) return null;
  const v = view.verdict;
  const tone =
    v.kind === "PAY_CASH" ? "text-fg" : v.kind === "BOOK_WITH_MILES" ? "text-success" : "text-warning";

  return (
    <section aria-label={t.title} className="rounded-xl border border-border bg-surface px-4 py-4 space-y-3">
      <div>
        <p className="text-xs font-semibold text-muted">{t.title}</p>
        <p role="status" className={`mt-1 text-base font-bold ${tone}`}>{t.verdict[v.kind]}</p>
        {v.savingsUsd > 0 && <p className="mt-0.5 text-sm text-fg">{t.saving(fmt(v.savingsUsd))}</p>}
        {v.kind !== "PAY_CASH" && v.kind !== "BOOK_WITH_MILES" && (
          <p className="mt-0.5 text-xs text-muted">{t.noSeat}</p>
        )}
        {v.deadline && <p className="mt-0.5 text-xs text-muted">{t.deadline(v.deadline)}</p>}
      </div>

      <ol className="space-y-2">
        {paths.filter((p) => keyPaths.has(p)).map((p) => (
          <li key={`${p.kind}-${p.label}`} className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg">
                {paths.indexOf(p) + 1}. {t.kind[p.kind]}
              </p>
              <p className="text-xs text-muted truncate">
                {p.label}
                {p.promoBonusPct ? ` · +${p.promoBonusPct}%${p.promoValidUntil ? ` ${t.until} ${p.promoValidUntil}` : ""}` : ""}
              </p>
              {p.kind === "CASH" && onExclude && p.airlineCodes.length > 0 && (
                <p className="mt-0.5 flex flex-wrap gap-1">
                  {p.airlineCodes.map((c) => (
                    <button key={c} type="button" className="text-[11px] text-muted underline" onClick={() => onExclude(c)}>
                      {t.hide} {c}
                    </button>
                  ))}
                </p>
              )}
              {p.kind !== "CASH" && (
                <p className={`text-[11px] mt-0.5 ${v.kind === "BOOK_WITH_MILES" && p === bestMiles?.path ? "text-success" : "text-warning"}`}>
                  {v.kind === "BOOK_WITH_MILES" && p === bestMiles?.path ? t.seatReported : t.seat}
                  {p.taxesUsd ? ` · ${t.taxes} ${fmt(p.taxesUsd)}` : ""}
                  {p.detail ? ` · ${t.flight} ${p.detail}` : ""}
                  {p.sameFlightCashUsd ? ` · ${t.sameCash} ${fmt(p.sameFlightCashUsd)}` : ""}
                </p>
              )}
            </div>
            <div className="text-right shrink-0">
              <p className="text-sm font-bold text-fg">{fmt(p.totalUsd)}</p>
              {p.kind === "MILES_TRANSFER" && <p className="text-[11px] text-muted">{t.transferTotal}</p>}
              <p className={`text-[11px] ${p.evidence === "VERIFIED" ? "text-success" : "text-warning"}`}>{t.ev[p.evidence]}</p>
            </div>
          </li>
        ))}
      </ol>
      {paths.length > keyPaths.size && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-semibold min-h-[44px] flex items-center">▸ {t.morePaths(paths.length - keyPaths.size)}</summary>
          <ol className="space-y-2">
        {paths.filter((p) => !keyPaths.has(p)).map((p) => (
          <li key={`${p.kind}-${p.label}`} className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg">
                {paths.indexOf(p) + 1}. {t.kind[p.kind]}
              </p>
              <p className="text-xs text-muted truncate">
                {p.label}
                {p.promoBonusPct ? ` · +${p.promoBonusPct}%${p.promoValidUntil ? ` ${t.until} ${p.promoValidUntil}` : ""}` : ""}
              </p>
              {p.kind === "CASH" && onExclude && p.airlineCodes.length > 0 && (
                <p className="mt-0.5 flex flex-wrap gap-1">
                  {p.airlineCodes.map((c) => (
                    <button key={c} type="button" className="text-[11px] text-muted underline" onClick={() => onExclude(c)}>
                      {t.hide} {c}
                    </button>
                  ))}
                </p>
              )}
              {p.kind !== "CASH" && (
                <p className={`text-[11px] mt-0.5 ${v.kind === "BOOK_WITH_MILES" && p === bestMiles?.path ? "text-success" : "text-warning"}`}>
                  {v.kind === "BOOK_WITH_MILES" && p === bestMiles?.path ? t.seatReported : t.seat}
                  {p.taxesUsd ? ` · ${t.taxes} ${fmt(p.taxesUsd)}` : ""}
                  {p.detail ? ` · ${t.flight} ${p.detail}` : ""}
                  {p.sameFlightCashUsd ? ` · ${t.sameCash} ${fmt(p.sameFlightCashUsd)}` : ""}
                </p>
              )}
            </div>
            <div className="text-right shrink-0">
              <p className="text-sm font-bold text-fg">{fmt(p.totalUsd)}</p>
              {p.kind === "MILES_TRANSFER" && <p className="text-[11px] text-muted">{t.transferTotal}</p>}
              <p className={`text-[11px] ${p.evidence === "VERIFIED" ? "text-success" : "text-warning"}`}>{t.ev[p.evidence]}</p>
            </div>
          </li>
        ))}
      </ol>
        </details>
      )}

      {key && bestMiles && v.kind !== "PAY_CASH" && (
        <details className="rounded-lg border border-border px-3 py-1" open={v.kind === "VERIFY_FIRST" || !!sightings[key]}>
          <summary className="cursor-pointer text-xs font-semibold text-fg min-h-[44px] flex items-center">▸ {t.seatTitle}</summary>
          <p className="text-[11px] text-muted">{t.seatHelp}</p>
          <p className="mt-1 whitespace-pre-line text-xs text-fg">{bookingDetails(bestMiles.flight, bestMiles.program, lang)}</p>
          {sightings[key] ? (
            <div className="mt-1.5 flex items-center gap-2">
              <p className="text-xs text-success">{t.seatSeen(sightings[key]!.seats)}</p>
              <button
                type="button"
                className="text-xs text-muted underline"
                onClick={() => {
                  clearSighting(browserStore(), key);
                  setSightings((s) => ({ ...s, [key]: null }));
                }}
              >
                {t.seatClear}
              </button>
            </div>
          ) : (
            <div className="mt-1.5 flex items-center gap-2">
              <label className="text-xs text-muted" htmlFor="award-seats">{t.seatCount}</label>
              <input
                id="award-seats"
                type="number"
                min={1}
                max={9}
                value={seatsInput}
                onChange={(e) => setSeatInput({ key, seats: Math.min(9, Math.max(1, Number(e.target.value) || 1)) })}
                className="w-14 rounded border border-border bg-surface px-2 py-1 text-xs"
              />
              <button
                type="button"
                className="rounded border border-border px-2 py-1 text-xs font-semibold text-fg"
                onClick={() => {
                  const checkedAt = new Date();
                  const sighting = writeSighting(browserStore(), key, seatsInput, checkedAt);
                  setNow(checkedAt);
                  setSightings((s) => ({ ...s, [key]: sighting }));
                }}
              >
                {t.seatSave}
              </button>
            </div>
          )}
        </details>
      )}

      {v.toVerify.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold text-muted">{t.toVerify}</p>
          <ul className="mt-0.5 list-disc pl-4 text-[11px] text-muted">
            {v.toVerify.map((x) => {
              const text = x.code === "AWARD_SEAT" ? t.verifyItem.AWARD_SEAT(x.program) : t.verifyItem[x.code];
              return <li key={text}>{text}</li>;
            })}
          </ul>
          {valuesDate && <p className="mt-1 text-[11px] text-muted">{t.valuesDate(valuesDate)}</p>}
        </div>
      )}
      {byFlight.length > 1 && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-semibold min-h-[44px] flex items-center">▸ {t.byFlightTitle}</summary>
          <p className="pb-1">{t.byFlightNote}</p>
          <ul className="space-y-2 pb-1">
            {byFlight.map((f, idx) => (
              <li key={`${f.searchId}-${idx}`} className="rounded-lg border border-border px-3 py-2 text-fg">
                <p className="font-semibold">{f.carriers.join(" + ") || "—"} <span className="font-normal text-muted">· {f.stops === 0 ? t.direct : t.stopsN(f.stops)}</span></p>
                <p>{fmt(f.cashUsd)}{f.cashEstimated ? <span className="text-muted"> · {t.ev.ESTIMATED}</span> : null}</p>
                {f.bestMiles ? (
                  <p className="text-muted">
                    {f.bestMiles.program}{f.bestMiles.via ? ` (${f.bestMiles.via})` : ""} · {fmt(f.bestMiles.totalUsd)}
                    {f.deltaUsd !== undefined && f.deltaUsd !== 0 ? ` · ${f.deltaUsd > 0 ? t.milesCheaper(fmt(f.deltaUsd)) : t.cashCheaper(fmt(-f.deltaUsd))}` : ""}
                  </p>
                ) : (
                  <p className="text-muted">{t.noMiles}</p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {alliance && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-semibold min-h-[44px] flex items-center">▸ {t.allTitle}</summary>
          <p className="pb-1">
            {t.allNote} {alliance.alliances.length ? alliance.alliances.join(", ") : "—"}
            {alliance.unknownCarriers.length > 0 && ` · ${t.allUnknown} ${alliance.unknownCarriers.join(", ")}`}
          </p>
          <ul className="space-y-1 pb-1">
            {alliance.rows.map((r) => (
              <li key={r.program} className="flex justify-between gap-3 text-fg">
                <span>{r.program}{r.via ? ` (${r.via})` : ""} <span className="text-muted">· {t.kind[r.purchase ? "MILES_PURCHASE" : r.how === "DIRECT" ? "MILES_DIRECT" : r.how === "ALLIANCE" ? "MILES_ALLIANCE" : "MILES_TRANSFER"]}</span></span>
                <span className="font-semibold">{fmt(r.totalUsd)}{r.purchase && ` · ${t.ev.UNKNOWN}`}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {purchase && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-semibold min-h-[44px] flex items-center">▸ {t.kind.MILES_PURCHASE}</summary>
          <p>{purchase.label} · {fmt(purchase.totalUsd)} · <span>{t.ev.UNKNOWN}</span></p>
          <p>{t.buyUnsourced}</p>
        </details>
      )}
      <details className="text-xs text-muted">
        <summary className="cursor-pointer font-semibold min-h-[44px] flex items-center">▸ {t.adjTitle}</summary>
        <div className="space-y-2 pb-1">
          <label className="block">
            <span className="block mb-1">{t.adjExtras} ({code})</span>
            <input type="number" min={0} step="any" inputMode="decimal" value={extrasText}
              onChange={(e) => {
                setExtrasText(e.target.value);
                const local = Number(e.target.value);
                setAdjust(normaliseAdjust({ ...adjust, cashExtrasUsd: unit ? unit.toUsd(local) : local }));
              }}
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-fg" />
          </label>
          <label className="block">
            <span className="block mb-1">{t.adjFee}</span>
            <input type="number" min={0} max={20} step="0.1" inputMode="decimal" value={adjust.purchaseFeePct || ""}
              onChange={(e) => setAdjust(normaliseAdjust({ ...adjust, purchaseFeePct: Number(e.target.value) }))}
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-fg" />
          </label>
          <p>{t.adjNote}</p>
        </div>
      </details>
    </section>
  );
}
