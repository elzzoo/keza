"use client";

import { deferBrowserRead } from "@/lib/deferBrowserRead";
import { useState, useMemo, useEffect, useRef } from "react";
import type { FlightResult } from "@/lib/engine";
import { FlightCard } from "./FlightCard";
import { FlightFilters, type SortBy } from "./FlightFilters";
import { CardRecommendation } from "./CardRecommendation";
import { PriceAlertForm } from "./PriceAlertForm";
import { isSyntheticFlight } from "@/lib/flightResultTrust";
import { PriceTrendBadge } from "./PriceTrendBadge";
import { TPCacheDisclaimer } from "./TPCacheDisclaimer";
import PortfolioCheck from "@/components/PortfolioCheck";
import { Badge, Button, EmptyState } from "@/components/ui";
import clsx from "clsx";
import { isBusinessMode } from "@/lib/businessMode";
import { convertPrice, formatUsdAmount } from "@/lib/convertCurrency";
import { resolveDisplayCurrency } from "@/lib/currency";
import { CashAlternatives } from "@/components/CashAlternatives";
import { PaymentPaths } from "@/components/PaymentPaths";
import { StatusFareHints } from "@/components/StatusFareHints";
import { DepartureTaxHint } from "@/components/DepartureTaxHint";
import { addExcluded, filterExcluded, readExcluded, removeExcluded } from "@/lib/excludedAirlines";
import { browserStore } from "@/lib/awardSeenStore";
import { useProfile } from "@/hooks/useProfile";

interface Props {
  results: FlightResult[];
  loading: boolean;
  lang: "fr" | "en";
  onBack: () => void;
  partial?: boolean;
  /** True while final results are still streaming in after partial were shown */
  liveRefreshing?: boolean;
  searchMeta?: { from: string; to: string; cabin: string };
  formatPrice?: (usd: number) => string;
  searchDate?: string;
}

const L = {
  fr: {
    results: "Résultats",
    found: (n: number) => `${n} vol${n !== 1 ? "s" : ""} trouvé${n !== 1 ? "s" : ""}`,
    best: "Meilleur prix",
    all: "Tous",
    miles: "Utilisez miles",
    cash: "Payez cash",
    empty: "Données indisponibles sur cette route actuellement",
    emptyDesc: "Nos sources de données couvrent mieux certaines routes. Essayez :",
    emptyTips: [
      "Essayer un aller simple : l’aller-retour n’apparaît que si un tarif existe dans les deux sens",
      "Choisir un jour proposé par le calendrier des prix",
      "Décocher le filtre \"Direct uniquement\"",
      "Vérifier sur le site de la compagnie : nos sources ne couvrent pas tous les vols",
    ],
    partial: "Résultats partiels affichés — certaines sources indisponibles",
    back: "← Nouvelle recherche",
    loading: "Recherche en cours…",
    businessBannerTitle: "Mode Business — comparaison vs prix Business cash",
    businessBannerDesc: "Les miles en Business offrent souvent 5–8× plus de valeur qu'en éco · Prix cash estimé (×4 éco)",
    qualityTitle: "Qualité des prix",
    qualityProviderQuote: "Tarif fournisseur",
    qualityCached: "Cache",
    qualityEstimated: "Estimé",
    qualityUnknown: "Non vérifié",
    qualityAllProviderQuote: "Tarifs issus des fournisseurs, parfois mis en cache. Confirmez prix et disponibilité avant réservation.",
    qualitySomeProviderQuote: "Une partie des tarifs provient des fournisseurs et peut être mise en cache. Confirmez prix et disponibilité avant réservation.",
    qualityCachedOnly: "Prix issus de cache fournisseur. Vérifiez le tarif final avant réservation.",
    qualityEstimatedOnly: "Prix indicatifs. Vérifiez auprès de la compagnie avant de décider.",
    qualityMixedEstimate: "Résultats mêlant cache fournisseur et estimations de route.",
    qualityUnknownOnly: "Source de prix non vérifiée. Confirmez le tarif final avant réservation.",
    qualityMixedUnknown: "Certains prix ont une source non vérifiée. Confirmez les tarifs avant réservation.",
    showingSorted: (visible: number, total: number, sort: string) =>
      `${visible} résultat${visible > 1 ? "s" : ""} sur ${total} affiché${visible > 1 ? "s" : ""} · trié par ${sort}`,
    sortValue: "meilleure valeur",
    sortPrice: "prix le plus bas",
    noDirect: "Aucun vol direct dans ces résultats",
    noDirectDesc: "Aucun horaire direct confirmé. Réinitialisez le filtre pour revoir les autres options.",
    noStops: "Aucun vol avec escale dans ces résultats",
    noStopsDesc: "Aucun horaire avec escale confirmé. Réinitialisez le filtre pour revoir les autres options.",
    noMiles: "Aucune option miles dans ce filtre",
    noMilesDesc: "Les vols affichés sont mieux classés en cash pour l’instant. Essayez « Tous » ou ajustez les escales.",
    noCash: "Aucun vol en cash trouvé",
    noCashDesc: "Tous les vols trouvés offrent une meilleure valeur avec les miles. Consultez l’onglet « Utilisez miles ».",
    resetFilters: "Réinitialiser les filtres",
  },
  en: {
    results: "Results",
    found: (n: number) => `${n} flight${n !== 1 ? "s" : ""} found`,
    best: "Best price",
    all: "All",
    miles: "Use miles",
    cash: "Use cash",
    empty: "Data unavailable for this route at the moment",
    emptyDesc: "Our data sources cover some routes better than others. Try:",
    emptyTips: [
      "Try a one-way search: a round trip only shows when both directions have a fare",
      "Pick a day offered by the price calendar",
      "Untick the \"Direct only\" filter",
      "Check the airline website: our sources do not cover every flight",
    ],
    partial: "Partial results shown — some sources unavailable",
    back: "← New search",
    loading: "Searching…",
    businessBannerTitle: "Business mode — compared against Business cash price",
    businessBannerDesc: "Miles in Business often deliver 5–8× more value than economy · Cash price estimated (×4 eco)",
    qualityTitle: "Price confidence",
    qualityProviderQuote: "Supplier quote",
    qualityCached: "Cache",
    qualityEstimated: "Estimated",
    qualityUnknown: "Unverified",
    qualityAllProviderQuote: "Fares come from suppliers and may be cached. Confirm price and availability before booking.",
    qualitySomeProviderQuote: "Some fares come from suppliers and may be cached. Confirm price and availability before booking.",
    qualityCachedOnly: "Prices come from provider cache. Verify the final fare before booking.",
    qualityEstimatedOnly: "Prices are indicative. Verify with the airline before deciding.",
    qualityMixedEstimate: "Results combine provider cache and route estimates.",
    qualityUnknownOnly: "Price source is unverified. Confirm the final fare before booking.",
    qualityMixedUnknown: "Some price sources are unverified. Confirm fares before booking.",
    showingSorted: (visible: number, total: number, sort: string) =>
      `${visible} of ${total} result${total > 1 ? "s" : ""} shown · sorted by ${sort}`,
    sortValue: "best value",
    sortPrice: "lowest price",
    noDirect: "No nonstop flights in these results",
    noDirectDesc: "No nonstop schedule was confirmed. Reset the filter to review other options.",
    noStops: "No connecting flights in these results",
    noStopsDesc: "No connecting schedule was confirmed. Reset the filter to review other options.",
    noMiles: "No miles options in this filter",
    noMilesDesc: "The visible flights currently rank better as cash fares. Try “All” or adjust the stops filter.",
    noCash: "No cash options found",
    noCashDesc: "All flights offer better value with miles. Check the “Use miles” tab.",
    resetFilters: "Reset filters",
  },
};

type ResultIconName = "signal" | "plane" | "info" | "warning";

function ResultIcon({ name, className = "h-4 w-4" }: { name: ResultIconName; className?: string }) {
  const common = {
    className,
    fill: "none",
    viewBox: "0 0 24 24",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (name === "signal") {
    return (
      <svg {...common}>
        <path d="M6 18h.01" />
        <path d="M10 14a6 6 0 0 1 8 0" />
        <path d="M6 10a12 12 0 0 1 16 0" />
      </svg>
    );
  }
  if (name === "plane") {
    return (
      <svg {...common}>
        <path d="M22 2 11 13" />
        <path d="m22 2-7 20-4-9-9-4 20-7Z" />
      </svg>
    );
  }
  if (name === "warning") {
    return (
      <svg {...common}>
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

type PriceQualitySummary = {
  providerQuote: number;
  cached: number;
  estimated: number;
  unknown: number;
};

function getPriceQuality(result: FlightResult): keyof PriceQualitySummary {
  if (isSyntheticFlight(result) || result.priceConfidence === "ESTIMATED" || result.priceIsEstimate || result.cabinPriceEstimated) {
    return "estimated";
  }
  const hasPositivePrice = [result.cashCost, result.totalPrice, result.price]
    .some((value) => typeof value === "number" && Number.isFinite(value) && value > 0);
  if (!hasPositivePrice) return "unknown";
  if (result.source === "TP") return "cached";
  if ((result.source === "DUFFEL" || result.source === "AMADEUS") && result.priceConfidence === "HIGH") return "providerQuote";
  return "unknown";
}

function getPriceQualitySummary(results: FlightResult[]): PriceQualitySummary {
  return results.reduce<PriceQualitySummary>(
    (summary, result) => {
      summary[getPriceQuality(result)] += 1;
      return summary;
    },
    { providerQuote: 0, cached: 0, estimated: 0, unknown: 0 }
  );
}

function getPriceQualityMessage(summary: PriceQualitySummary, lang: "fr" | "en") {
  const t = L[lang];
  if (summary.providerQuote > 0 && summary.cached === 0 && summary.estimated === 0 && summary.unknown === 0) return t.qualityAllProviderQuote;
  if (summary.providerQuote > 0) return t.qualitySomeProviderQuote;
  if (summary.unknown > 0 && summary.cached === 0 && summary.estimated === 0) return t.qualityUnknownOnly;
  if (summary.unknown > 0) return t.qualityMixedUnknown;
  if (summary.estimated > 0 && summary.cached > 0) return t.qualityMixedEstimate;
  if (summary.estimated > 0) return t.qualityEstimatedOnly;
  return t.qualityCachedOnly;
}

function comparableCashPrice(result: FlightResult): number {
  return Number.isFinite(result.cashCost) && result.cashCost > 0
    ? result.cashCost
    : Number.POSITIVE_INFINITY;
}

// Miles only win when they also beat the cheapest ticket of the whole search.
function milesBeatCheapestTicket(result: FlightResult, cheapestCash: number): boolean {
  return !isSyntheticFlight(result) && result.recommendation === "USE_MILES" && result.milesCost < cheapestCash;
}

// What the traveller would actually spend on this itinerary.
function effectivePrice(result: FlightResult, cheapestCash: number): number {
  return milesBeatCheapestTicket(result, cheapestCash) ? result.milesCost : comparableCashPrice(result);
}

export function getFlightResultKey(flight: FlightResult): string {
  const airlines = [...flight.airlines].sort().join("+") || "unknown";
  const returnAirlines = [...(flight.returnAirlines ?? [])].sort().join("+") || "none";
  // If every identity field below is identical, the rows are indistinguishable
  // in the UI and should already have been deduped by provider merge logic.
  const bookingOrPrice = flight.bookingLink ?? `price:${flight.totalPrice ?? flight.price}`;

  return [
    flight.searchId,
    flight.source ?? "unknown",
    flight.from,
    flight.to,
    airlines,
    `stops:${flight.stops ?? 0}`,
    `duration:${flight.duration ?? 0}`,
    flight.tripType,
    flight.cabin,
    `return:${returnAirlines}:${flight.returnPrice ?? 0}`,
    bookingOrPrice,
  ].join("|");
}

function SkeletonCard() {
  return (
    <div className="bg-surface rounded-2xl border border-border overflow-hidden">
      <div className="skeleton h-10 rounded-none" />
      <div className="p-5 space-y-4">
        <div className="flex justify-between">
          <div className="skeleton h-10 w-16 rounded-lg" />
          <div className="skeleton h-6 w-20 rounded-full" />
          <div className="skeleton h-10 w-16 rounded-lg" />
        </div>
        <div className="flex gap-2">
          <div className="skeleton h-6 w-24 rounded-lg" />
          <div className="skeleton h-6 w-20 rounded-lg" />
        </div>
        <div className="h-px bg-border" />
        <div className="grid grid-cols-2 gap-3">
          <div className="skeleton h-20 rounded-xl" />
          <div className="skeleton h-20 rounded-xl" />
        </div>
        <div className="skeleton h-3 rounded-full" />
      </div>
    </div>
  );
}

/**
 * Flight results display component. Renders ranked flights with tabs (all/miles/cash),
 * filtering by stops, sorting by value/price/duration, and shows live results as they stream.
 * Each FlightCard displays cash vs miles options with confidence badges and booking links.
 *
 * @param Props - Results props including flight results array, loading state, language, and formatPrice callback
 */
export function Results({ results: allResults, loading, lang, onBack, partial, liveRefreshing, searchMeta, formatPrice, searchDate }: Props) {
  const t = L[lang];
  const { currency, exchangeRates } = useProfile();
  const [excluded, setExcluded] = useState<string[]>([]);
  useEffect(() => deferBrowserRead(() => setExcluded(readExcluded(browserStore()))), []);
  const results = useMemo(() => filterExcluded(allResults, excluded), [allResults, excluded]);

  // Use provided formatPrice, or convert USD to user's currency and format
  const fmt = formatPrice ?? ((usd: number) => formatUsdAmount(usd, currency, exchangeRates));

  const [tab, setTab] = useState<"all" | "miles" | "cash">("all");
  const [stopFilter, setStopFilter] = useState<"all" | "direct" | "stops">("all");
  const [sortBy, setSortBy] = useState<SortBy>("value");
  // Track when live refresh completes to show a freshness timestamp
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const prevRefreshing = useRef(false);
  useEffect(() => {
    if (prevRefreshing.current && !liveRefreshing) {
      setLastUpdatedAt(new Date());
    }
    prevRefreshing.current = liveRefreshing ?? false;
  }, [liveRefreshing]);

  // Screen readers only announce a live region that changes after it is mounted.
  const announcement = useRef<HTMLParagraphElement>(null);
  const announcedCount = allResults.filter((r) => r.source !== "SYNTHETIC").length;
  useEffect(() => {
    if (!loading && announcement.current) {
      announcement.current.textContent = lang === "fr" ? `Résultats affichés : ${announcedCount} tarif(s)` : `Results ready: ${announcedCount} fare(s)`;
    }
  }, [loading, announcedCount, lang]);

  const stopsFiltered = useMemo(() => {
    let r = [...results];
    if (stopFilter === "direct") r = r.filter(x => !isSyntheticFlight(x) && (x.stops ?? 0) === 0);
    if (stopFilter === "stops")  r = r.filter(x => !isSyntheticFlight(x) && (x.stops ?? 0) > 0);
    return r;
  }, [results, stopFilter]);

  const sourcedResults = useMemo(() => results.filter(r => !isSyntheticFlight(r)), [results]);
  // Every verdict, tab and card compares with the tickets the stop filter leaves visible.
  const cheapestCash = useMemo(() => Math.min(...stopsFiltered.filter(r => !isSyntheticFlight(r)).map(comparableCashPrice)), [stopsFiltered]);
  const indicativeCount = results.length - sourcedResults.length;

  const counts = useMemo(() => ({
    miles: stopsFiltered.filter(r => milesBeatCheapestTicket(r, cheapestCash)).length,
    cash:  stopsFiltered.filter(r => !isSyntheticFlight(r) && !milesBeatCheapestTicket(r, cheapestCash)).length,
  }), [stopsFiltered, cheapestCash]);

  const bestPrice = Number.isFinite(cheapestCash) ? cheapestCash : 0;
  const priceQuality = useMemo(() => getPriceQualitySummary(results), [results]);
  const priceQualityItems = [
    { key: "provider-quote", label: t.qualityProviderQuote, count: priceQuality.providerQuote, tone: "neutral" as const },
    { key: "cached", label: t.qualityCached, count: priceQuality.cached, tone: "warning" as const },
    { key: "estimated", label: t.qualityEstimated, count: priceQuality.estimated, tone: "neutral" as const },
    { key: "unknown", label: t.qualityUnknown, count: priceQuality.unknown, tone: "neutral" as const },
  ].filter(item => item.count > 0);

  // Use milesOptions from the best-deal result, fallback to first result
  const bestResultOptions =
    sourcedResults.find(r => r.bestOption?.isBestDeal === true)?.milesOptions ??
    sourcedResults[0]?.milesOptions ??
    [];

  // Check if there are any direct flights
  const hasDirectFlights = sourcedResults.some(r => (r.stops ?? 0) === 0);
  const allWithStops = sourcedResults.length > 0 && !hasDirectFlights;

  const filtered = useMemo(() => {
    let r = [...stopsFiltered];
    if (tab === "miles") r = r.filter(x => milesBeatCheapestTicket(x, cheapestCash));
    if (tab === "cash")  r = r.filter(x => !isSyntheticFlight(x) && !milesBeatCheapestTicket(x, cheapestCash));
    r.sort((a, b) => {
      if (isSyntheticFlight(a) !== isSyntheticFlight(b)) return isSyntheticFlight(a) ? 1 : -1;
      if (sortBy === "price") {
        const aPrice = comparableCashPrice(a);
        const bPrice = comparableCashPrice(b);
        return aPrice === bPrice ? 0 : aPrice - bPrice;
      }
      const diff = effectivePrice(a, cheapestCash) - effectivePrice(b, cheapestCash);
      return diff || b.savings - a.savings;
    });
    return r;
  }, [stopsFiltered, tab, sortBy, cheapestCash]);

  const emptyState = useMemo(() => {
    if (results.length === 0) {
      return { title: t.empty, desc: t.emptyDesc, tips: t.emptyTips, canReset: false };
    }
    if (stopsFiltered.length === 0 && stopFilter === "direct") {
      return { title: t.noDirect, desc: t.noDirectDesc, tips: [], canReset: true };
    }
    if (stopsFiltered.length === 0 && stopFilter === "stops") {
      return { title: t.noStops, desc: t.noStopsDesc, tips: [], canReset: true };
    }
    if (tab === "miles") {
      return { title: t.noMiles, desc: t.noMilesDesc, tips: [], canReset: true };
    }
    if (tab === "cash") {
      return { title: t.noCash, desc: t.noCashDesc, tips: [], canReset: true };
    }
    return { title: t.empty, desc: t.emptyDesc, tips: t.emptyTips, canReset: true };
  }, [results.length, stopFilter, stopsFiltered.length, tab, t]);

  const resetResultsView = () => {
    setTab("all");
    setStopFilter("all");
    setSortBy("value");
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-fade-up" aria-busy="true">
        <div role="status" className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-primary">
            <ResultIcon name="signal" className="h-4 w-4" />
          </span>
          <span className="text-sm text-muted font-medium flex-1">
            {lang === "fr" ? "Recherche des tarifs disponibles…" : "Searching available fares…"}
          </span>
          <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-primary/25 border-t-primary" aria-hidden="true" />
        </div>
        {[1, 2, 3].map(i => <SkeletonCard key={i} />)}
      </div>
    );
  }

  const tabStyles: Record<string, { active: string; inactive: string }> = {
    all:   { active: "bg-surface-2 text-fg border-border", inactive: "bg-surface text-muted border-border hover:border-subtle hover:text-fg" },
    miles: { active: "bg-primary/15 text-blue-400 border-primary/30", inactive: "bg-surface text-muted border-border hover:border-primary/30 hover:text-blue-400" },
    cash:  { active: "bg-warning/15 text-warning border-warning/30", inactive: "bg-surface text-muted border-border hover:border-warning/30 hover:text-warning" },
  };

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Back + header */}
      <p ref={announcement} role="status" className="sr-only" />
      {liveRefreshing && (
        <p className="rounded-lg border border-warning/30 px-3 py-2 text-xs text-warning">
          {lang === "fr" ? "Actualisation en cours : la comparaison ci-dessous est provisoire." : "Still updating: the comparison below is provisional."}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={onBack}
          className="text-sm text-muted hover:text-fg transition-colors font-medium flex items-center gap-1"
        >
          {t.back}
        </button>
        <div className="flex items-center gap-2">
          {liveRefreshing ? (
            <span className="flex items-center gap-1.5 text-[11px] text-muted animate-pulse">
              <span className="w-2 h-2 rounded-full border border-primary border-t-transparent animate-spin" />
              {lang === "fr" ? "Mise à jour…" : "Updating…"}
            </span>
          ) : lastUpdatedAt ? (
            <span className="text-[10px] text-muted/60">
              {lang === "fr"
                ? `Mis à jour à ${lastUpdatedAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
                : `Updated at ${lastUpdatedAt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`}
            </span>
          ) : null}
          <span className="text-right text-xs text-subtle">
            {indicativeCount > 0
              ? lang === "fr"
                ? `${sourcedResults.length} tarif${sourcedResults.length !== 1 ? "s" : ""} trouvé${sourcedResults.length !== 1 ? "s" : ""} · ${indicativeCount} itinéraire${indicativeCount !== 1 ? "s" : ""} indicatif${indicativeCount !== 1 ? "s" : ""}`
                : `${sourcedResults.length} fare${sourcedResults.length !== 1 ? "s" : ""} found · ${indicativeCount} indicative itinerar${indicativeCount !== 1 ? "ies" : "y"}`
              : t.found(sourcedResults.length)}
          </span>
        </div>
      </div>

      {/* Stat tiles */}
      {results.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 stagger-children">
          <div className="bg-surface rounded-xl border border-border px-4 py-3 text-center animate-scale-in hover-lift">
            <p className="text-xl font-black text-fg">{sourcedResults.length}</p>
            <p className="text-[11px] text-muted mt-0.5">
              {indicativeCount > 0
                ? (lang === "fr" ? "tarifs trouvés" : "fares found")
                : (lang === "fr" ? "vols trouvés" : "flights found")}
            </p>
          </div>
          <div className="bg-surface rounded-xl border border-border px-4 py-3 text-center animate-scale-in hover-lift">
            <p className={`font-black text-warning ${fmt(bestPrice).length > 10 ? "text-sm" : "text-xl"}`}>
              {bestPrice > 0 ? <><span className="text-xs font-medium text-muted mr-0.5">{lang === "fr" ? "dès" : "from"}</span>{fmt(bestPrice)}</> : "—"}
            </p>
            <p className="text-[11px] text-muted mt-0.5">{t.best}</p>
          </div>
        </div>
      )}

      {results.length > 0 && !loading && <PaymentPaths results={stopsFiltered} lang={lang} fmt={fmt} unit={{ code: resolveDisplayCurrency(currency, exchangeRates), toUsd: (v) => convertPrice(v, resolveDisplayCurrency(currency, exchangeRates), "USD", exchangeRates) }} onExclude={(c) => setExcluded(addExcluded(browserStore(), c))} />}

      <StatusFareHints results={stopsFiltered} lang={lang} />

      {results[0] && (
        <DepartureTaxHint from={searchMeta?.from ?? results[0].from} to={searchMeta?.to ?? results[0].to} lang={lang} />
      )}

      {results.length > 0 && !loading && stopsFiltered[0] && <CashAlternatives from={stopsFiltered[0].from} to={stopsFiltered[0].to} lang={lang} />}

      {excluded.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
          <span>{lang === "fr" ? "Compagnies masquées :" : "Hidden airlines:"}</span>
          {excluded.map((c) => (
            <button key={c} type="button" className="rounded border border-border px-1.5 py-0.5" onClick={() => setExcluded(removeExcluded(browserStore(), c))} aria-label={lang === "fr" ? `Réafficher ${c}` : `Show ${c} again`}>
              {c} ×
            </button>
          ))}
        </div>
      )}

      {/* Price source confidence */}
      {results.length > 0 && (
        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-fg">{t.qualityTitle}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                {getPriceQualityMessage(priceQuality, lang)}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {priceQualityItems.map(item => (
                <Badge
                  key={item.key}
                  tone={item.tone}
                  className="whitespace-nowrap"
                >
                  {item.label}
                  <span className="tabular-nums text-fg">{item.count}</span>
                </Badge>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Price trend badge */}
      {results.length > 0 && searchMeta && (
        <PriceTrendBadge from={searchMeta.from} to={searchMeta.to} lang={lang} />
      )}

      {/* No direct flights info banner */}
      {allWithStops && (
        <div className="bg-surface rounded-xl border border-border/50 px-4 py-3 flex items-start gap-3">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-blue-500/25 bg-blue-500/10 text-blue-300">
            <ResultIcon name="info" className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-xs font-semibold text-fg">
              {lang === "fr"
                ? "Aucun vol direct trouvé dans nos sources de données"
                : "No nonstop flights found in our data sources"}
            </p>
            <p className="text-[11px] text-muted mt-1 leading-relaxed">
              {lang === "fr"
                ? "Des vols directs existent peut-être sur cette route. Notre moteur compare les prix avec escale ci-dessous. Vérifiez aussi sur le site de la compagnie pour les vols directs."
                : "Nonstop flights may exist on this route. Our engine compares connecting fares below. Check the airline's website directly for nonstop options."}
            </p>
          </div>
        </div>
      )}

      {/* Partial results warning */}
      {partial && results.length > 0 && (
        <div className="bg-warning/10 rounded-xl border border-warning/25 px-4 py-3 flex items-center gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-warning/25 bg-warning/10 text-warning">
            <ResultIcon name="warning" className="h-3.5 w-3.5" />
          </span>
          <p className="text-xs font-semibold text-warning">{t.partial}</p>
        </div>
      )}

      {/* Business/First mode contextual banner */}
      {results.length > 0 && searchMeta && isBusinessMode(searchMeta.cabin) && (
        <div className="flex items-center gap-3 px-4 py-3 bg-primary/10 border border-primary/20 rounded-xl">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-primary">
            <ResultIcon name="plane" className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-blue-300">{t.businessBannerTitle}</p>
            <p className="text-[11px] text-muted mt-0.5">{t.businessBannerDesc}</p>
          </div>
        </div>
      )}

      {/* Recommendation tabs */}
      <div
        role="tablist"
        aria-label={lang === "fr" ? "Filtrer les résultats" : "Filter results"}
        className="flex gap-2 overflow-x-auto scrollbar-none"
      >
        {(["all", "miles", "cash"] as const).map(k => {
          const count = k === "all" ? stopsFiltered.length : counts[k as keyof typeof counts];
          const s = tabStyles[k];
          return (
            <button
              key={k}
              id={`results-tab-${k}`}
              role="tab"
              aria-selected={tab === k}
              aria-controls="results-tabpanel"
              tabIndex={tab === k ? 0 : -1}
              onClick={() => setTab(k)}
              onKeyDown={(e) => {
                const keys = ["all", "miles", "cash"] as const;
                const i = keys.indexOf(k);
                const next = e.key === "ArrowRight" ? (i + 1) % 3 : e.key === "ArrowLeft" ? (i + 2) % 3 : e.key === "Home" ? 0 : e.key === "End" ? 2 : -1;
                if (next < 0) return;
                e.preventDefault();
                setTab(keys[next]);
                document.getElementById(`results-tab-${keys[next]}`)?.focus();
              }}
              className={clsx(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 whitespace-nowrap",
                tab === k ? s.active : s.inactive
              )}
            >
              {t[k]}
              <span
                aria-hidden="true"
                className={clsx(
                  "text-[10px] px-1.5 py-0.5 rounded-full font-bold",
                  tab === k ? "bg-white/15" : "bg-surface-2 text-muted"
                )}
              >
                {count}
              </span>
              <span className="sr-only">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      {results.length > 0 && (
        <FlightFilters
          stopFilter={stopFilter}
          sortBy={sortBy}
          onStopFilter={setStopFilter}
          onSortBy={setSortBy}
          lang={lang}
        />
      )}

      {results.length > 0 && (
        <p className="text-xs text-muted">
          {t.showingSorted(filtered.length, results.length, sortBy === "price" ? t.sortPrice : t.sortValue)}
        </p>
      )}

      {/* TP Cache Disclaimer — shown if any results have TP source */}
      {results.length > 0 && results.some(r => r.source === "TP") && (
        <TPCacheDisclaimer lang={lang} />
      )}

      {/* Cards */}
      <div
        id="results-tabpanel"
        role="tabpanel"
        aria-labelledby={`results-tab-${tab}`}
      >
      {filtered.length === 0 ? (
        <EmptyState
          icon={<ResultIcon name="plane" className="h-5 w-5 animate-float" />}
          title={emptyState.title}
          description={emptyState.desc}
          tips={emptyState.tips}
          action={emptyState.canReset ? (
            <Button type="button" variant="secondary" size="sm" onClick={resetResultsView} className="mt-2">
              {t.resetFilters}
            </Button>
          ) : undefined}
        />
      ) : (
        <div className="space-y-3 stagger-children">
          {filtered.map((f, i) => (
            <div key={getFlightResultKey(f)} className="animate-fade-up">
              <FlightCard
                flight={f}
                lang={lang}
                formatPrice={formatPrice}
                searchDate={searchDate}
                isGlobalBest={i === 0 && tab !== "cash" && sortBy === "value"}
                cheapestCash={Number.isFinite(cheapestCash) ? cheapestCash : undefined}
              />
            </div>
          ))}
        </div>
      )}
      </div>

      {sourcedResults.length > 0 && <CardRecommendation results={sourcedResults} lang={lang} formatPrice={formatPrice} />}

      {sourcedResults.length > 0 && (
        <PortfolioCheck milesOptions={bestResultOptions} lang={lang} />
      )}

      {results.length > 0 && searchMeta && bestPrice > 0 && (
        <PriceAlertForm
          from={searchMeta.from}
          to={searchMeta.to}
          cabin={searchMeta.cabin}
          currentPrice={bestPrice}
          lang={lang}
          formatPrice={formatPrice}
        />
      )}
    </div>
  );
}
