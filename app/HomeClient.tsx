"use client";

import { deferBrowserRead } from "@/lib/deferBrowserRead";
import { tripDateKey } from "@/lib/awardSeenStore";
import { useState, useCallback, useRef, useEffect, lazy, Suspense } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { FlightResult } from "@/lib/engine";
import { Header }        from "@/components/Header";
import { Footer }        from "@/components/Footer";
import { TrustBar }      from "@/components/TrustBar";
import { SearchForm, type SearchFormHandle } from "@/components/SearchForm";
import { SearchSkeleton } from "@/components/SearchSkeleton";

const Results = lazy(() => import("@/components/Results").then(module => ({ default: module.Results })));

// Below-the-fold homepage components — lazy loaded
const OnboardingWizard     = dynamic(() => import("@/components/OnboardingWizard").then(m => m.OnboardingWizard), { ssr: false });
const DealSpotlight        = dynamic(() => import("@/components/DealSpotlight").then(m => m.DealSpotlight), { ssr: false });
const CheapestRouteBanner  = dynamic(() => import("@/components/CheapestRouteBanner").then(m => m.CheapestRouteBanner), { ssr: false });
const DealsStrip           = dynamic(() => import("@/components/DealsStrip").then(m => m.DealsStrip), { ssr: false });
const DestinationsGrid = dynamic(() => import("@/components/DestinationsGrid").then(m => m.DestinationsGrid), { ssr: false });
const RecentSearches   = dynamic(() => import("@/components/RecentSearches").then(m => m.RecentSearches), { ssr: false });
const ShareButton      = dynamic(() => import("@/components/ShareButton").then(m => m.ShareButton), { ssr: false });
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useProfile }    from "@/hooks/useProfile";
import { useCurrency }   from "@/hooks/useCurrency";
import { trackRecentSearch } from "@/lib/analytics";
import { clearHomeLocaleHandoff, readHomeLocaleHandoff, saveHomeLocaleHandoff } from "@/lib/homeLocaleHandoff";

// Below-the-fold — lazy loaded to reduce initial JS bundle
const NearbyFares         = dynamic(() => import("@/components/NearbyFares").then(m => m.NearbyFares), { ssr: false });
const MultiDateCompare    = dynamic(() => import("@/components/MultiDateCompare").then(m => m.MultiDateCompare), { ssr: false });
const HowItWorks          = dynamic(() => import("@/components/HowItWorks").then(m => m.HowItWorks), { ssr: false });
const PromoBanner         = dynamic(() => import("@/components/PromoBanner").then(m => m.PromoBanner), { ssr: false });
const MilesCalculatorWidget = dynamic(() => import("@/components/MilesCalculatorWidget").then(m => m.MilesCalculatorWidget), { ssr: false });
const ProgramsWidget      = dynamic(() => import("@/components/ProgramsWidget").then(m => m.ProgramsWidget), { ssr: false });
const PwaInstallBanner       = dynamic(() => import("@/components/PwaInstallBanner").then(m => m.PwaInstallBanner), { ssr: false });
const TrendingRoutesWidget   = dynamic(() => import("@/components/TrendingRoutesWidget").then(m => m.TrendingRoutesWidget), { ssr: false });
import { NewsletterSignup }  from "@/components/NewsletterSignup";
import { DataTrustPanel } from "@/components/DataTrustPanel";

interface HomeClientProps {
  defaultLang?: "fr" | "en";
}

export function HomeClient({ defaultLang = "fr" }: HomeClientProps) {
  const router = useRouter();
  const [handoff] = useState(() => readHomeLocaleHandoff(defaultLang));
  const { profile, setLang: saveLang, recordSearch } = useProfile();
  const { formatPrice } = useCurrency();

  const lang = defaultLang;
  const [results,         setResults]        = useState<FlightResult[]>(handoff?.results ?? []);
  const [partial,         setPartial]        = useState(handoff?.partial ?? false);
  const [loading,         setLoading]        = useState(false);
  const [liveRefreshing,  setLiveRefreshing] = useState(false);
  const [hasSearched,     setHasSearched]    = useState(handoff?.hasSearched ?? false);
  const [searchCount,     setSearchCount]    = useState(0);
  const [prefillFrom, setPrefillFrom] = useState<string | undefined>();
  const [prefillTo,   setPrefillTo]   = useState<string | undefined>();
  const [lastSearch, setLastSearch]   = useState<{from:string;to:string;date:string;returnDate?:string;cabin:string;tripType:"oneway"|"roundtrip";passengers?:number} | null>(handoff?.lastSearch ?? null);
  const [sharedParams, setSharedParams] = useState<{date?:string;returnDate?:string;cabin?:"economy"|"premium"|"business"|"first";tripType?:"oneway"|"roundtrip";pax?:number} | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const searchFormRef = useRef<SearchFormHandle>(null);

  useEffect(() => {
    document.documentElement.lang = defaultLang;
    clearHomeLocaleHandoff();
  }, [defaultLang]);

  // Read URL search params on mount to pre-fill shared search + store referral code
  useEffect(() => deferBrowserRead(() => {
    if (handoff) return;
    const params = new URLSearchParams(window.location.search);
    const urlFrom = params.get("from");
    const urlTo = params.get("to");
    if (urlFrom) setPrefillFrom(urlFrom);
    if (urlTo) setPrefillTo(urlTo);
    // Store referral code in sessionStorage for use at alert creation
    const ref = params.get("ref");
    if (ref) {
      sessionStorage.setItem("keza_ref", ref);
      // Clean ref from URL without reload
      const clean = new URL(window.location.href);
      clean.searchParams.delete("ref");
      window.history.replaceState({}, "", clean.toString());
    }
    // Store extra params so SearchForm can be pre-filled via lastSearch
    const urlDate = params.get("date");
    const urlCabin = params.get("cabin");
    const urlTripType = params.get("tripType");
    const urlPax = params.get("pax");
    if (urlDate || urlCabin || urlTripType || urlPax) {
      setSharedParams({
        date: urlDate ?? undefined,
        returnDate: params.get("returnDate") ?? undefined,
        cabin: urlCabin as "economy" | "premium" | "business" | "first" | undefined,
        tripType: (urlTripType as "oneway" | "roundtrip") ?? undefined,
        pax: urlPax ? parseInt(urlPax, 10) : undefined,
      });
    }
  }), [handoff]);

  const captureHandoff = useCallback((newLang: "fr" | "en") => {
    const draft = searchFormRef.current?.getDraft();
    if (draft) {
      saveHomeLocaleHandoff(newLang, {
        draft,
        results,
        partial: partial || loading || liveRefreshing,
        hasSearched: hasSearched && results.length > 0,
        lastSearch,
      });
    }
  }, [hasSearched, lastSearch, liveRefreshing, loading, partial, results]);

  const handleLangChange = useCallback((newLang: "fr" | "en") => {
    captureHandoff(newLang);
    saveLang(newLang);
    const target = newLang === "en" ? "/en" : "/";
    router.replace(`${target}${window.location.search}${window.location.hash}`);
  }, [captureHandoff, router, saveLang]);

  const handleResults = useCallback((r: FlightResult[], isPartial?: boolean) => {
    setResults(r);
    setPartial(isPartial ?? false);
    setHasSearched(true);
    if (!isPartial) setSearchCount(c => c + 1);
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);

    // Record search in profile
    if (lastSearch && r.length > 0) {
      const best = r.reduce((a, b) => b.savings > a.savings ? b : a, r[0]);
      recordSearch({
        ...lastSearch,
        bestSavings: best.savings,
        recommendation: best.recommendation,
      });
    }
  }, [lastSearch, recordSearch]);

  const handleSearchStart = useCallback((params: {from:string;to:string;date:string;cabin:string;tripType:"oneway"|"roundtrip"}) => {
    setLastSearch(params);
    // Collapse the hero on the click itself: doing it when results land shifts the page.
    setHasSearched(true);
    setResults([]); // Clear previous results immediately to prevent contamination
    setPartial(false);
    setLoading(true);
  }, []);

  const handleBack = () => {
    setResults([]); setHasSearched(false); setLiveRefreshing(false);
  };

  return (
    <div className="min-h-screen bg-bg flex flex-col
      max-sm:[&>header>div:first-child]:gap-2 max-sm:[&>header>div:first-child]:px-2
      max-sm:[&>header>div:first-child>div]:gap-1">
      {/* Onboarding wizard — shown once to new users, lazy-loaded */}
      <OnboardingWizard lang={lang} />
      <Header lang={lang} onLangChange={handleLangChange} />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 pb-12">

        {/* -- Hero ------------------------------------------------- */}
        {!hasSearched && (
          <div className="mx-auto max-w-2xl py-3 sm:pb-6 sm:pt-8">
            <h1 className="text-[22px] font-black leading-tight tracking-tight text-fg sm:text-4xl">
              {lang === "fr"
                ? "Comparez ce que vous paierez vraiment pour votre vol"
                : "Compare what you will really pay for your flight"}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-5 text-muted sm:text-base sm:leading-6">
              {lang === "fr"
                ? "Argent, points de carte, miles achetés. Chaque chiffre est vérifié, estimé ou inconnu."
                : "Cash, card points, purchased miles. Each figure is verified, estimated, or unknown."}
            </p>
          </div>
        )}

        {/* -- Compact heading in results mode ---------------------- */}
        {hasSearched && (
          <div className="pt-6 pb-4">
            <div className="flex items-center justify-between">
              <span className="font-black text-lg">
                <span className="text-primary">Xali</span>
                <span className="text-fg">fly</span>
              </span>
              <span className="text-xs text-muted">
                {lang === "fr" ? "Cash ou Miles ?" : "Cash or Miles?"}
              </span>
            </div>
          </div>
        )}

        {/* -- Search form ------------------------------------------ */}
        {/* Use the shared form's field labels to lay out dates and passengers on mobile. */}
        <div className="mx-auto max-w-2xl
          [&_button]:min-h-11 [&_button]:min-w-11 [&_select]:min-h-11
          [&_input[aria-label][aria-autocomplete=list]]:min-h-11
          max-sm:[&_form>div]:space-y-2 max-sm:[&_form>div]:p-3
          max-sm:[&_button[aria-haspopup=listbox]]:px-2
          max-sm:[&_div:has(>.grid-cols-7)]:overflow-x-auto
          max-sm:[&_.grid-cols-7]:grid-cols-[repeat(7,minmax(44px,1fr))]
          min-[360px]:max-sm:[&_div:has(>div>label[for=keza-ret-date])]:grid-cols-2
          min-[360px]:max-sm:[&_div:has(>input[type=date])>div]:px-2
          min-[360px]:max-sm:[&_div:has(>input[type=date])>div>svg]:hidden
          min-[360px]:max-sm:[&_div:has(>div>#keza-pax-label)]:grid-cols-[3fr_2fr]
          min-[360px]:max-sm:[&_div:has(>div>#keza-pax-label)]:gap-2
          min-[360px]:max-sm:[&_[aria-labelledby=keza-cabin-label]>button]:px-1
          min-[360px]:max-sm:[&_[aria-labelledby=keza-cabin-label]>button]:text-xs
          min-[360px]:max-sm:[&_div:has(>#keza-pax-label)>div]:min-h-11
          min-[360px]:max-sm:[&_div:has(>#keza-pax-label)>div]:px-0
          min-[360px]:max-sm:[&_div:has(>#keza-pax-label)>div>span]:text-xs">
          <SearchForm
            ref={searchFormRef}
            initialDraft={handoff?.draft}
            initialHasSearched={handoff?.hasSearched}
            onResults={handleResults}
            onLoading={setLoading}
            onSearchStart={handleSearchStart}
            onLiveRefreshing={setLiveRefreshing}
            lang={lang}
            initialFrom={prefillFrom}
            initialTo={prefillTo}
            savedPrograms={profile?.programs}
            savedCabin={profile?.cabin}
            initialCabin={sharedParams?.cabin}
            formatPrice={formatPrice}
            initialDate={sharedParams?.date}
            initialTripType={sharedParams?.tripType}
            initialPax={sharedParams?.pax}
            initialReturnDate={sharedParams?.returnDate}
          />
        </div>

        {!hasSearched && (
          <div className="mx-auto mt-4 max-w-2xl">
            <section aria-labelledby="home-example-title" className="rounded-2xl border border-border bg-surface px-3 py-2.5 sm:px-4">
              <h2 id="home-example-title" className="text-sm font-bold text-fg">
                {lang === "fr" ? "Dakar vers Paris · 4 voyageurs" : "Dakar to Paris · 4 travelers"}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {lang === "fr" ? "Exemple fictif · Totaux pour 4 en FCFA" : "Illustrative example · Totals for 4 in FCFA"}
              </p>
              <dl className="mt-2 divide-y divide-border border-t border-border text-xs sm:text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 py-2">
                  <dt className="text-fg">
                    {lang === "fr" ? "Billet en argent" : "Cash fare"}
                    <span className="ml-1.5 text-emerald-700 dark:text-success">{lang === "fr" ? "Vérifié" : "Verified"}</span>
                  </dt>
                  <dd className="whitespace-nowrap font-bold tabular-nums text-fg">
                    {lang === "fr" ? "920 000 FCFA" : "920,000 FCFA"}
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 py-2">
                  <dt className="text-fg">
                    {lang === "fr" ? "Miles via transfert" : "Miles from transfers"}
                    <span className="ml-1.5 text-amber-800 dark:text-warning">{lang === "fr" ? "Estimé" : "Estimated"}</span>
                    <span className="block text-xs text-muted">
                      {lang === "fr" ? "Valeur des points et taxes" : "Value of points and taxes"}
                    </span>
                  </dt>
                  <dd className="whitespace-nowrap font-bold tabular-nums text-fg">
                    {lang === "fr" ? "520 000 FCFA" : "520,000 FCFA"}
                  </dd>
                </div>
              </dl>
              <p className="border-t border-border pt-2 text-xs font-medium text-amber-800 dark:text-warning">
                {lang === "fr"
                  ? "Place prime à vérifier avant tout achat de miles"
                  : "Check award seat availability before buying miles"}
              </p>
            </section>
            <DataTrustPanel lang={lang} compact className="mt-3 text-muted" />
          </div>
        )}

        <div className="mt-4">
          <TrustBar lang={lang} />
        </div>

        {/* -- Deal proof and trending routes ---------------------- */}
        {!hasSearched && (
          <div className="mt-6 space-y-2 animate-fade-up">
            <TrendingRoutesWidget lang={lang} />
            <DealSpotlight
              lang={lang}
              onDealClick={(from, to) => {
                setPrefillFrom(from);
                setPrefillTo(to);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
            <CheapestRouteBanner
              lang={lang}
              formatPrice={formatPrice}
              onDealClick={(from, to) => {
                setPrefillFrom(from);
                setPrefillTo(to);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
            <DealsStrip
              lang={lang}
              onDealClick={(from, to) => {
                setPrefillFrom(from);
                setPrefillTo(to);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          </div>
        )}

        {/* -- Results ---------------------------------------------- */}
        {(hasSearched || loading) && (
          <div ref={resultsRef} className="mt-6">
            {hasSearched && !loading && lastSearch && (
              <div className="flex justify-end mb-3">
                <ShareButton
                  lang={lang}
                  searchParams={{
                    from: lastSearch.from,
                    to: lastSearch.to,
                    date: lastSearch.date,
                    returnDate: lastSearch.returnDate,
                    cabin: lastSearch.cabin,
                    tripType: lastSearch.tripType,
                    pax: lastSearch.passengers,
                  }}
                />
              </div>
            )}
            <ErrorBoundary lang={lang}>
              <Suspense fallback={<SearchSkeleton />}>
                <Results
                  results={results}
                  loading={loading}
                  lang={lang}
                  onBack={handleBack}
                  partial={partial}
                  liveRefreshing={liveRefreshing}
                  searchMeta={lastSearch ? { from: lastSearch.from, to: lastSearch.to, cabin: lastSearch.cabin } : undefined}
                  formatPrice={formatPrice}
                  searchDate={lastSearch ? tripDateKey(lastSearch.date, lastSearch.tripType, lastSearch.returnDate) : undefined}
                />
              </Suspense>
            </ErrorBoundary>
            {hasSearched && !loading && !liveRefreshing && results.length === 0 && lastSearch && (
              <NearbyFares
                lang={lang}
                formatPrice={formatPrice}
                legs={[
                  { from: lastSearch.from, to: lastSearch.to, date: lastSearch.date },
                  ...(lastSearch.tripType === "roundtrip" && lastSearch.returnDate
                    ? [{ from: lastSearch.to, to: lastSearch.from, date: lastSearch.returnDate }]
                    : []),
                ]}
                onPick={(leg) => {
                  searchFormRef.current?.searchOneWay(leg.from, leg.to, leg.date);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}
            {hasSearched && !loading && results.length > 0 && lastSearch && (
              <div className="mt-4">
                <ErrorBoundary lang={lang}>
                  <MultiDateCompare
                    searchParams={{
                      from: lastSearch.from,
                      to: lastSearch.to,
                      cabin: lastSearch.cabin,
                      tripType: lastSearch.tripType,
                      date: lastSearch.date,
                      returnDate: lastSearch.returnDate,
                      passengers: lastSearch.passengers,
                    }}
                    lang={lang}
                    formatPrice={formatPrice}
                  />
                </ErrorBoundary>
              </div>
            )}
          </div>
        )}

        {/* -- Homepage content (hidden during results) ------------- */}
        {!hasSearched && (
          <div className="mt-8 space-y-8 animate-fade-up">
            {/* Recent searches (from profile) */}
            {profile && profile.recentSearches.length > 0 && (
              <RecentSearches
                searches={profile.recentSearches}
                lang={lang}
                onSelect={(from, to) => {
                  trackRecentSearch(from, to);
                  setPrefillFrom(from);
                  setPrefillTo(to);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}

            {/* Destinations + Calculateur — side by side on desktop */}
            <div id="routes" className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {/* Destinations (takes 2/3 on desktop) */}
              <div className="lg:col-span-2">
                <DestinationsGrid
                  lang={lang}
                  onSelect={(iata) => {
                    setPrefillTo(iata);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              </div>
              {/* Calculateur + Programmes (takes 1/3 on desktop, full width on mobile) */}
              <div className="lg:col-span-1 lg:sticky lg:top-20 space-y-4">
                <MilesCalculatorWidget lang={lang} />
                <ProgramsWidget lang={lang} />
              </div>
            </div>

            {/* Newsletter opt-in */}
            <NewsletterSignup lang={lang} variant="inline" />

            {/* Promo banner */}
            <PromoBanner lang={lang} />

            {/* How it works */}
            <HowItWorks lang={lang} />

            {/* Recommendation legend */}
            <div className="bg-surface rounded-2xl border border-border p-5 space-y-3">
              <h2 className="section-rule">
                {lang === "fr" ? "Nos recommandations" : "Our recommendations"}
              </h2>
              <div className="space-y-2.5">
                {[
                  {
                    bg: "bg-primary/15",
                    text: "text-blue-400",
                    border: "border-primary/30",
                    label: lang === "fr" ? "MILES GAGNENT" : "MILES WIN",
                    desc: lang === "fr"
                      ? "La valeur de vos miles est supérieure au prix cash. Rachetez vos points !"
                      : "Your miles value exceeds the cash price. Redeem your points!",
                    icon: "✈",
                  },
                  {
                    bg: "bg-success/10",
                    text: "text-success",
                    border: "border-success/25",
                    label: lang === "fr" ? "SI VOUS AVEZ LES MILES" : "IF YOU HAVE MILES",
                    desc: lang === "fr"
                      ? "Valeur correcte. Bon choix selon votre programme et vos points disponibles."
                      : "Decent value. Good choice depending on your program and available points.",
                    icon: "✓",
                  },
                  {
                    bg: "bg-warning/10",
                    text: "text-warning",
                    border: "border-warning/25",
                    label: lang === "fr" ? "CASH GAGNE" : "CASH WINS",
                    desc: lang === "fr"
                      ? "Le prix cash est plus avantageux. Gardez vos miles pour une meilleure occasion."
                      : "Cash price is more advantageous. Save your miles for a better deal.",
                    icon: "$",
                  },
                ].map((item) => (
                  <div key={item.label} className="flex items-start gap-3">
                    <div className={`flex-shrink-0 px-2.5 py-1 rounded-lg ${item.bg} border ${item.border} flex items-center justify-center`}>
                      <span className={`${item.text} text-[10px] font-black tracking-wide whitespace-nowrap`}>{item.icon} {item.label.split(" ")[0]}</span>
                    </div>
                    <p className="text-xs text-muted leading-relaxed flex-1">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      </main>

      {!hasSearched && <Footer lang={lang} />}
      {/* PWA install banner — shown after 2 searches if browser supports it */}
      <PwaInstallBanner lang={lang} searchCount={searchCount} />
    </div>
  );
}
