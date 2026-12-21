"use client";

import { tripDateKey } from "@/lib/awardSeenStore";
import { useState, useCallback, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { SearchForm, type SearchFormHandle } from "@/components/SearchForm";
import { Results } from "@/components/Results";
import { PriceAlertForm } from "@/components/PriceAlertForm";

// Lazy-load below-the-fold components to reduce initial JS bundle
const PriceHeatmap = dynamic(() => import("@/components/PriceHeatmap").then(m => m.PriceHeatmap), { ssr: false });
const PriceHistoryChartLazy = dynamic(() => import("@/components/PriceHistoryChart").then(m => m.PriceHistoryChart), { ssr: false });
import type { FlightResult } from "@/lib/engine";
import { airportsMap } from "@/data/airports";
import { useProAccess } from "@/hooks/useProAccess";
import { localizedPath } from "@/lib/localizedPath";
import { formatUsdAmount } from "@/lib/convertCurrency";
import { useProfile } from "@/hooks/useProfile";
import {
  clearFlightRouteLocaleHandoff,
  readFlightRouteLocaleHandoff,
  saveFlightRouteLocaleHandoff,
} from "@/lib/flightRouteLocaleHandoff";

// ─── RouteMeta interface (sourced from @/data/routeMeta when available) ──────

interface RouteMeta {
  durationMin: number;
  airlines: string[];
  bestPrograms: string[];
  seasonTip: { fr: string; en: string };
  milesToEconomy: number;
  milesToBusiness: number;
  isNonstop: boolean;
  hub?: string;
}

// ─── Props ───────────────────────────────────────────────────────────────────

interface Props {
  from: string;
  to: string;
  fromCity: string;
  fromCityFr: string;
  toCity: string;
  toCityFr: string;
  fromFlag: string;
  toFlag: string;
  cheapestPrice: number | null;
  cheapestDate: string | null;
  priceCount: number;
  relatedRoutes: string[];
  routeMeta?: RouteMeta;
  defaultLang?: "fr" | "en";
}

// ─── Route Health Badge ───────────────────────────────────────────────────────
// Visual coverage indicator: shows how many loyalty programs are active on this
// route. Pre-search: derived from routeMeta.bestPrograms + priceCount (static).
// Post-search: dynamically computed from actual milesOptions in results.

type HealthStatus = "green" | "orange" | "red";

function RouteHealthBadge({
  bestPrograms,
  results,
  hasSearched,
  priceCount,
  fr,
}: {
  bestPrograms: string[];
  results: FlightResult[];
  hasSearched: boolean;
  priceCount: number;
  fr: boolean;
}) {
  let status: HealthStatus;
  let label: string;

  if (hasSearched) {
    // Count distinct programs that actually returned miles options
    const programsFound = new Set(
      results.flatMap((r) => r.milesOptions?.map((m) => m.program) ?? [])
    ).size;
    const expected = Math.max(bestPrograms.length, 1);

    if (programsFound >= expected) {
      status = "green";
      label = fr
        ? `${programsFound} programme${programsFound > 1 ? "s" : ""} actif${programsFound > 1 ? "s" : ""}`
        : `${programsFound} program${programsFound > 1 ? "s" : ""} active`;
    } else if (programsFound > 0) {
      status = "orange";
      label = fr
        ? `${programsFound}/${expected} programmes`
        : `${programsFound}/${expected} programs`;
    } else {
      status = "red";
      label = fr ? "Aucun programme actif" : "No programs active";
    }
  } else {
    // Static: based on data quality indicators
    const hasPrograms = bestPrograms.length >= 2;
    const hasPrices = priceCount >= 10;

    if (hasPrograms && hasPrices) {
      status = "green";
      label = fr ? "Couverture complète" : "Full coverage";
    } else if (bestPrograms.length >= 1 || priceCount > 0) {
      status = "orange";
      label = fr ? "Couverture partielle" : "Partial coverage";
    } else {
      status = "red";
      label = fr ? "Données limitées" : "Limited data";
    }
  }

  const colorMap: Record<HealthStatus, string> = {
    green: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
    orange: "bg-amber-500/15 text-amber-400 border-amber-500/20",
    red:   "bg-red-500/15 text-red-400 border-red-500/20",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${colorMap[status]}`}
      title={fr ? "Couverture des programmes de fidélité" : "Loyalty program coverage"}
    >
      <span className="text-[8px] leading-none">●</span>
      {label}
    </span>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

function formatMiles(miles: number): string {
  // Format as "~25 000" style (space-separated thousands, French convention)
  return "~" + miles.toLocaleString("fr-FR");
}

type RouteInsightIconName = "flight" | "airlines" | "programs" | "calendar" | "warning";

function RouteInsightIcon({
  name,
  className = "h-4 w-4",
}: {
  name: RouteInsightIconName;
  className?: string;
}) {
  if (name === "warning") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
        <path d="M12 8v5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M12 17h.01" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M10.29 4.86 2.82 17.8A2.1 2.1 0 0 0 4.64 21h14.72a2.1 2.1 0 0 0 1.82-3.2L13.71 4.86a2.1 2.1 0 0 0-3.42 0Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }

  if (name === "airlines") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
        <path d="M4 20V8l8-4 8 4v12" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M9 20v-6h6v6M8 9h.01M12 9h.01M16 9h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (name === "programs") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
        <path d="m12 3 2.7 5.47 6.04.88-4.37 4.26 1.03 6.01L12 16.78l-5.4 2.84 1.03-6.01-4.37-4.26 6.04-.88L12 3Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }

  if (name === "calendar") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
        <path d="M7 3v3M17 3v3M4 9h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="4" y="5" width="16" height="16" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="M10.5 20.5 13 13l7.5-2.5a1 1 0 0 0 .1-1.86L4.7 2.16a1 1 0 0 0-1.27 1.27l6.48 15.9a1 1 0 0 0 1.86-.1Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="m13 13-4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

// ─── Component ───────────────────────────────────────────────────────────────

export function RoutePageClient({
  from, to, fromCity, fromCityFr, toCity, toCityFr,
  fromFlag, toFlag, cheapestPrice, cheapestDate, priceCount,
  relatedRoutes, routeMeta, defaultLang,
}: Props) {
  const router = useRouter();
  const routeId = `${from}-${to}`;
  const routeLang = defaultLang ?? "fr";
  const [handoff] = useState(() => readFlightRouteLocaleHandoff(routeLang, routeId));
  const searchFormRef = useRef<SearchFormHandle>(null);
  const lang = routeLang;
  const { currency, exchangeRates } = useProfile();
  const [results, setResults] = useState<FlightResult[]>(handoff?.results ?? []);
  const [loading, setLoading] = useState(false);
  const [searchDate, setSearchDate] = useState<string | undefined>(undefined);
  const [hasSearched, setHasSearched] = useState(handoff?.hasSearched ?? false);

  useEffect(() => {
    document.documentElement.lang = routeLang;
    clearFlightRouteLocaleHandoff();
  }, [routeLang]);

  const handleLangChange = (target: "fr" | "en") => {
    const draft = searchFormRef.current?.getDraft();
    if (draft) {
      saveFlightRouteLocaleHandoff(target, routeId, {
        draft,
        results,
        hasSearched: hasSearched && results.length > 0,
      });
    }
    const path = localizedPath(window.location.pathname, target);
    router.replace(`${path}${window.location.search}${window.location.hash}`, { scroll: false });
  };
  const { isActive: hasProAccess } = useProAccess();
  const fr = lang === "fr";
  const proHref = fr ? "/pro" : "/en/pro";

  const handleSearchStart = useCallback((params?: { date: string; returnDate?: string; tripType?: string }) => {
    setSearchDate(params ? tripDateKey(params.date, params.tripType, params.returnDate) : undefined);
    setResults([]);
    setHasSearched(false);
    setLoading(true);
  }, []);

  const handleResults = (r: FlightResult[]) => {
    setResults(r);
    setHasSearched(true);
  };

  function routeLabel(route: string): string {
    const [f, t] = route.split("-");
    const fa = airportsMap[f];
    const ta = airportsMap[t];
    const fc = fr ? (fa?.city ?? f) : (fa?.cityEn ?? f);
    const tc = fr ? (ta?.city ?? t) : (ta?.cityEn ?? t);
    return `${fc} → ${tc}`;
  }

  const displayFromCity = fr ? fromCityFr : fromCity;
  const displayToCity = fr ? toCityFr : toCity;

  return (
    <div className="min-h-screen bg-bg flex flex-col">
      <Header lang={lang} onLangChange={handleLangChange} />

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 pb-12">
        {/* Breadcrumb */}
        <nav className="pt-4 pb-2 text-xs text-muted">
          <Link href={fr ? "/" : "/en"} className="hover:text-fg transition-colors">Xalifly</Link>
          <span className="mx-1.5">/</span>
          <span className="text-fg">{from} → {to}</span>
        </nav>

        {/* Hero */}
        <div className="pt-4 pb-8 space-y-4">
          <div className="flex items-center gap-3">
            {fromFlag && <span className="text-3xl">{fromFlag}</span>}
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-fg leading-tight">
                {fr
                  ? `Vols ${displayFromCity} → ${displayToCity}`
                  : `Flights ${displayFromCity} → ${displayToCity}`
                }
              </h1>
              <p className="text-sm text-muted mt-1">
                {fr
                  ? "Xalifly calcule si vos miles valent plus que le prix cash."
                  : "Xalifly calculates whether your miles are worth more than cash — in real time."
                }
              </p>
              {routeMeta && (
                <div className="mt-2">
                  <RouteHealthBadge
                    bestPrograms={routeMeta.bestPrograms}
                    results={results}
                    hasSearched={hasSearched}
                    priceCount={priceCount}
                    fr={fr}
                  />
                </div>
              )}
            </div>
            {toFlag && <span className="text-3xl ml-auto">{toFlag}</span>}
          </div>

          {/* Price summary card */}
          {cheapestPrice && (
            <div className="bg-surface rounded-2xl border border-border p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400 text-xl font-black">
                ↓
              </div>
              <div className="flex-1">
                <p className="text-sm text-muted">
                  {fr ? "Plus bas prix indicatif, ce mois-ci et le suivant" : "Lowest indicative price, this month and next"}
                </p>
                <p className="text-2xl font-black text-fg">
                  {formatUsdAmount(cheapestPrice, currency, exchangeRates)}
                  <span className="text-sm font-normal text-muted ml-2">
                    {fr ? "à partir du" : "from"}{" "}
                    {cheapestDate && new Date(cheapestDate + "T12:00:00").toLocaleDateString(
                      fr ? "fr-FR" : "en-US",
                      { day: "numeric", month: "short" }
                    )}
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-subtle">
                  {priceCount} {fr ? "dates analysées" : "dates analyzed"}
                </p>
                {priceCount < 10 && priceCount > 0 && (
                  <p className="mt-0.5 inline-flex items-center justify-end gap-1 text-xs text-amber-500/80">
                    <RouteInsightIcon name="warning" className="h-3.5 w-3.5" />
                    {fr
                      ? "Couverture partielle — plus de dates à venir"
                      : "Partial coverage — more dates coming"}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Search form (pre-filled) */}
        <div className="mb-6">
          <SearchForm
            ref={searchFormRef}
            initialDraft={handoff?.draft}
            initialHasSearched={handoff?.hasSearched}
            onResults={handleResults}
            onLoading={setLoading}
            onSearchStart={handleSearchStart}
            lang={lang}
            initialFrom={from}
            initialTo={to}
          />
        </div>

        {/* Results */}
        {(hasSearched || loading) && (
          <div className="mb-8">
            <Results
              results={results}
              loading={loading}
              lang={lang}
              onBack={() => { setResults([]); setHasSearched(false); }}
              searchDate={searchDate}
            />
          </div>
        )}

        {/* SEO editorial content — shown before any search */}
        {!hasSearched && (
          <div className="space-y-8 mt-4">

            {/* ── Price Heatmap ── */}
            <PriceHeatmap
              from={from}
              to={to}
              lang={lang}
              cabin="economy"
            />

            {/* ── Route Analysis ── */}
            {routeMeta && (
              <div className="bg-surface rounded-2xl border border-border p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-fg uppercase tracking-wide">
                    {fr ? "Analyse de la route" : "Route analysis"}
                  </h2>
                  <span className="text-sm font-semibold text-muted">
                    {from} → {to}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Duration */}
                  <div className="flex items-start gap-3 rounded-xl bg-surface-2 border border-border px-4 py-3">
                    <RouteInsightIcon name="flight" className="mt-0.5 h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted uppercase tracking-wider mb-0.5">
                        {fr ? "Durée" : "Duration"}
                      </p>
                      <p className="text-sm font-semibold text-fg">
                        {formatDuration(routeMeta.durationMin)}
                        {" · "}
                        {routeMeta.isNonstop
                          ? (fr ? "Direct" : "Nonstop")
                          : (fr ? "Avec escale" : "With stop")
                        }
                      </p>
                    </div>
                  </div>

                  {/* Airlines */}
                  <div className="flex items-start gap-3 rounded-xl bg-surface-2 border border-border px-4 py-3">
                    <RouteInsightIcon name="airlines" className="mt-0.5 h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted uppercase tracking-wider mb-0.5">
                        {fr ? "Compagnies" : "Airlines"}
                      </p>
                      <p className="text-sm font-semibold text-fg">
                        {routeMeta.airlines.join(", ")}
                      </p>
                    </div>
                  </div>

                  {/* Best programs */}
                  <div className="flex items-start gap-3 rounded-xl bg-surface-2 border border-border px-4 py-3">
                    <RouteInsightIcon name="programs" className="mt-0.5 h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted uppercase tracking-wider mb-0.5">
                        {fr ? "Meilleurs programmes" : "Best programs"}
                      </p>
                      <p className="text-sm font-semibold text-fg">
                        {routeMeta.bestPrograms.join(" · ")}
                      </p>
                    </div>
                  </div>

                  {/* Season tip */}
                  <div className="flex items-start gap-3 rounded-xl bg-surface-2 border border-border px-4 py-3">
                    <RouteInsightIcon name="calendar" className="mt-0.5 h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted uppercase tracking-wider mb-0.5">
                        {fr ? "Meilleure période" : "Best season"}
                      </p>
                      <p className="text-sm font-semibold text-fg">
                        {fr ? routeMeta.seasonTip.fr : routeMeta.seasonTip.en}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── Combien de miles faut-il ? ── */}
            {routeMeta && (
              <div className="bg-surface rounded-2xl border border-border p-5 space-y-4">
                <h2 className="text-lg font-bold text-fg">
                  {fr
                    ? "Combien de miles faut-il ?"
                    : "How many miles do you need?"
                  }
                </h2>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left text-muted font-medium pb-2 pr-4">
                          {fr ? "Classe" : "Cabin"}
                        </th>
                        <th className="text-left text-muted font-medium pb-2 pr-4">
                          {fr ? "Miles (approx)" : "Miles (approx)"}
                        </th>
                        <th className="text-left text-muted font-medium pb-2">
                          {fr ? "vs Cash" : "vs Cash"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      <tr>
                        <td className="py-3 pr-4 font-semibold text-fg">
                          {fr ? "Économique" : "Economy"}
                        </td>
                        <td className="py-3 pr-4 font-mono text-primary font-bold">
                          {formatMiles(routeMeta.milesToEconomy)}{" "}
                          <span className="text-muted font-normal">miles</span>
                        </td>
                        <td className="py-3 text-muted text-xs">
                          {fr ? "Lancez une recherche ↑" : "Search above ↑"}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 pr-4 font-semibold text-fg">
                          {fr ? "Business" : "Business"}
                        </td>
                        <td className="py-3 pr-4 font-mono text-primary font-bold">
                          {formatMiles(routeMeta.milesToBusiness)}{" "}
                          <span className="text-muted font-normal">miles</span>
                        </td>
                        <td className="py-3 text-muted text-xs">
                          {fr ? "Lancez une recherche ↑" : "Search above ↑"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <p className="text-xs text-muted border-t border-border pt-3">
                  {fr
                    ? "Ces chiffres sont des estimations. Lancez une recherche pour voir la valeur exacte de vos miles sur cette route."
                    : "These figures are estimates. Run a search to see the exact value of your miles on this route."
                  }
                </p>
              </div>
            )}

            {/* ── Nonstop or via hub? ── */}
            {routeMeta && (
              <div className="bg-surface rounded-2xl border border-border p-5 space-y-2">
                <h2 className="text-lg font-bold text-fg">
                  {fr ? "Nonstop ou escale ?" : "Nonstop or via a hub?"}
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  {routeMeta.isNonstop
                    ? (fr
                        ? `Des vols directs existent sur ${displayFromCity} → ${displayToCity}. Un vol sans escale vous fait gagner du temps et simplifie l'utilisation de miles.`
                        : `Nonstop flights exist on ${displayFromCity} → ${displayToCity}. Flying direct saves time and often simplifies miles redemptions.`
                      )
                    : (fr
                        ? `Il n'existe pas de vol direct sur ${displayFromCity} → ${displayToCity}. La plupart des itinéraires transitent par${routeMeta.hub ? ` ${routeMeta.hub}` : " un hub"}. Pensez à vérifier la disponibilité de miles sur chaque segment séparément.`
                        : `There are no nonstop flights on ${displayFromCity} → ${displayToCity}. Most itineraries connect through${routeMeta.hub ? ` ${routeMeta.hub}` : " a hub"}. Consider checking miles availability on each segment separately.`
                      )
                  }
                </p>
              </div>
            )}

            {/* ── General info section ── */}
            <div className="bg-surface rounded-2xl border border-border p-5 space-y-4">
              <h2 className="text-lg font-bold text-fg">
                {fr
                  ? `Comment économiser sur ${displayFromCity} → ${displayToCity}`
                  : `How to save on ${displayFromCity} → ${displayToCity}`
                }
              </h2>
              <div className="space-y-3 text-sm text-muted leading-relaxed">
                <p>
                  {fr
                    ? `Xalifly compare automatiquement le prix cash et le coût en miles pour ${displayFromCity} → ${displayToCity}. Nous analysons 33 programmes de fidélité et vérifions si un transfert de points de carte bancaire (American Express et autres programmes à points) serait moins cher.`
                    : `Xalifly automatically compares the cash price and miles cost for ${displayFromCity} → ${displayToCity}. We analyze 33 loyalty programs and check if transferring credit card points (American Express and other points programmes) would be cheaper.`
                  }
                </p>
                <p>
                  {fr
                    ? "Notre calendrier de prix vous montre les jours les moins chers du mois — plus besoin de deviner."
                    : "Our price calendar shows you the cheapest days of the month — no more guessing."
                  }
                </p>
              </div>
            </div>

            {/* ── Tips ── */}
            <div className="bg-surface rounded-2xl border border-border p-5 space-y-3">
              <h2 className="text-lg font-bold text-fg">
                {fr ? "Astuces pour cette route" : "Tips for this route"}
              </h2>
              <ul className="space-y-2 text-sm text-muted">
                <li className="flex items-start gap-2">
                  <span className="text-primary mt-0.5">✦</span>
                  {fr
                    ? "Utilisez le calendrier de prix pour trouver les jours les moins chers"
                    : "Use the price calendar to find the cheapest days"
                  }
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-primary mt-0.5">✦</span>
                  {fr
                    ? "Renseignez vos programmes miles pour des recommandations personnalisées"
                    : "Enter your miles programs for personalized recommendations"
                  }
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-primary mt-0.5">✦</span>
                  {fr
                    ? "Comparez les classes (Éco, Business, First) — les économies en miles sont souvent plus grandes en Business"
                    : "Compare cabins (Eco, Business, First) — miles savings are often bigger in Business"
                  }
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-primary mt-0.5">✦</span>
                  {fr
                    ? "Vérifiez les transferts de points bancaires — parfois plus avantageux que l'achat direct"
                    : "Check bank point transfers — sometimes cheaper than buying miles directly"
                  }
                </li>
                {/* Route-specific season tip */}
                {routeMeta && (
                  <li className="flex items-start gap-2">
                    <span className="text-primary mt-0.5">✦</span>
                    {fr ? routeMeta.seasonTip.fr : routeMeta.seasonTip.en}
                  </li>
                )}
              </ul>
            </div>

            {/* ── Price history chart (Pro only) ── */}
            {hasProAccess ? (
              <PriceHistoryChartLazy from={from} to={to} lang={lang} />
            ) : (
              <div className="bg-surface-2 border border-dashed border-primary/40 rounded-xl px-6 py-8 text-center">
                <p className="text-sm text-muted mb-3">
                  {fr ? "Historique des prix sur 30 jours avec Pro" : "30-day price history with Pro"}
                </p>
                <Link href={proHref} className="inline-block bg-primary text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-primary/80 transition-colors">
                  {fr ? "Voir l’offre Pro" : "View Pro plan"}
                </Link>
              </div>
            )}

            <div>
              <h2 className="section-rule mb-4">
                {fr ? "Suivre ce vol" : "Track this flight"}
              </h2>
              <PriceAlertForm
                from={from}
                to={to}
                cabin="economy"
                currentPrice={cheapestPrice ?? 500}
                lang={lang}
              />
            </div>

            {/* ── Related routes ── */}
            {relatedRoutes.length > 0 && (
              <div>
                <h2 className="section-rule mb-3">
                  {fr ? "Routes similaires" : "Related routes"}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {relatedRoutes.map(route => {
                    const [rf, rt] = route.split("-");
                    const rfa = airportsMap[rf];
                    const rta = airportsMap[rt];
                    return (
                      <Link
                        key={route}
                        href={`${fr ? "" : "/en"}/flights/${route}`}
                        className="bg-surface-2 border border-border rounded-xl px-4 py-3 hover:border-primary/40 hover:bg-primary/5 transition-all group"
                      >
                        <div className="flex items-center gap-1.5 text-sm">
                          {rfa?.flag && <span>{rfa.flag}</span>}
                          <span className="font-bold text-fg">{rf}</span>
                          <span className="text-subtle group-hover:text-primary">→</span>
                          <span className="font-bold text-fg">{rt}</span>
                          {rta?.flag && <span>{rta.flag}</span>}
                        </div>
                        <p className="text-[11px] text-muted mt-0.5 truncate">
                          {routeLabel(route)}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <Footer lang={lang} />
    </div>
  );
}
