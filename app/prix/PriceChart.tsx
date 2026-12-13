// app/prix/PriceChart.tsx
"use client";

import { useState, useMemo, useEffect } from "react";
import type { Destination, Region } from "@/data/destinations";
import type { DestinationPriceHistory, MonthlyPrice } from "@/lib/priceHistory";
import type { DealRecommendation } from "@/lib/dealsEngine";
import { destinationCity, destinationCountry, destinationMonthLabel } from "@/lib/destinationLocale";

interface Props {
  histories: DestinationPriceHistory[];
  destinations: Destination[];
  lang: "fr" | "en";
}

type RegionFilter = "all" | Region;

const REGION_FILTERS: { key: RegionFilter; labelFr: string; labelEn: string }[] = [
  { key: "all",          labelFr: "Toutes",       labelEn: "All" },
  { key: "africa",       labelFr: "Afrique",      labelEn: "Africa" },
  { key: "europe",       labelFr: "Europe",       labelEn: "Europe" },
  { key: "americas",     labelFr: "Amériques",    labelEn: "Americas" },
  { key: "asia",         labelFr: "Asie",         labelEn: "Asia" },
  { key: "middle-east",  labelFr: "M-Orient",     labelEn: "Mid-East" },
  { key: "oceania",      labelFr: "Océanie",      labelEn: "Oceania" },
];

const REC_COLORS: Record<DealRecommendation, string> = {
  USE_MILES: "#3b82f6",
  NEUTRAL:   "#10b981",
  USE_CASH:  "#f59e0b",
};

const REC_LABELS_FR: Record<DealRecommendation, string> = {
  USE_MILES: "MILES GAGNENT",
  NEUTRAL:   "SI VOUS AVEZ LES MILES",
  USE_CASH:  "CASH GAGNE",
};

const REC_LABELS_EN: Record<DealRecommendation, string> = {
  USE_MILES: "MILES WIN",
  NEUTRAL:   "IF YOU HAVE MILES",
  USE_CASH:  "CASH WINS",
};

function WarningIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="M12 4 3.8 18.5h16.4L12 4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 9v4M12 16.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function TipIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="M9 18h6M10 21h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M8 14.5c-1.3-1.1-2-2.7-2-4.5a6 6 0 1 1 12 0c0 1.8-.8 3.5-2.1 4.6-.7.6-.9 1.1-.9 1.9H9c0-.8-.3-1.4-1-2Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// SVG viewBox: 0 0 400 80. Points mapped into y ∈ [5, 75].
function buildSparkline(monthlyPrices: MonthlyPrice[]): {
  polylinePoints: string;
  areaPath: string;
  dots: { x: number; y: number; price: number; isBest: boolean; isWorst: boolean }[];
  minPrice: number;
  maxPrice: number;
  minIdx: number;
  maxIdx: number;
} {
  const prices = monthlyPrices.map((m) => m.price);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const range = maxPrice - minPrice || 1;

  const dots = monthlyPrices.map((m, i) => {
    const x = (i / 11) * 400;
    const y = 75 - ((m.price - minPrice) / range) * 70;
    return { x, y, price: m.price, isBest: false, isWorst: false };
  });

  const minIdx = prices.indexOf(minPrice);
  const maxIdx = prices.indexOf(maxPrice);

  dots[minIdx].isBest = true;
  dots[maxIdx].isWorst = true;

  const polylinePoints = dots.map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(" ");
  const areaPath = `M0,80 L${dots.map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(" L")} L400,80 Z`;

  return { polylinePoints, areaPath, dots, minPrice, maxPrice, minIdx, maxIdx };
}

/**
 * Public export — guards against empty data before delegating to the real chart.
 * React rules of hooks require that hooks are always called, so we can't put an
 * early-return guard inside the component that uses useState/useEffect.
 */
export function PriceChart({ histories, destinations, lang }: Props) {
  if (!histories || histories.length === 0 || !destinations || destinations.length === 0) {
    return (
      <div className="bg-surface border border-border rounded-2xl p-8 flex flex-col items-center gap-3 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400">
          <WarningIcon />
        </span>
        <p className="font-bold text-fg">
          {lang === "fr" ? "Données temporairement indisponibles" : "Data temporarily unavailable"}
        </p>
      </div>
    );
  }
  return <PriceChartInner histories={histories} destinations={destinations} lang={lang} />;
}

/** Inner chart — only rendered when histories & destinations are non-empty */
function PriceChartInner({ histories, destinations, lang }: Props) {
  const recLabels = lang === "fr" ? REC_LABELS_FR : REC_LABELS_EN;
  const fromLabel = lang === "fr" ? "depuis Dakar (DSS)" : "from Dakar (DSS)";
  const monthLabel = (month: MonthlyPrice) => destinationMonthLabel(month, lang);

  // Default: Africa → first Africa destination (CMN = Casablanca)
  const [regionFilter, setRegionFilter] = useState<RegionFilter>("africa");
  const [selectedIata, setSelectedIata] = useState<string>("CMN");
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);

  const filteredDests = useMemo(
    () =>
      regionFilter === "all"
        ? destinations
        : destinations.filter((d) => d.region === regionFilter),
    [destinations, regionFilter]
  );

  const handleRegionChange = (key: RegionFilter) => {
    setRegionFilter(key);
    const first = key === "all" ? destinations[0] : destinations.find((d) => d.region === key);
    if (first) setSelectedIata(first.iata);
    setSelectedMonthIdx(null);
  };

  // Reset selected month when destination changes
  useEffect(() => {
    setSelectedMonthIdx(null);
  }, [selectedIata]);

  const selectedDest = destinations.find((d) => d.iata === selectedIata) ?? destinations[0];
  const selectedCity = destinationCity(selectedDest, lang);
  const selectedCountry = destinationCountry(selectedDest, lang);
  const history = histories.find((h) => h.iata === selectedIata) ?? histories[0];
  const { monthlyPrices, bestMonths, worstMonths } = history;

  const bestMonthLabels = bestMonths.map((i) => monthLabel(monthlyPrices[i]));
  const worstMonthLabels = worstMonths.map((i) => monthLabel(monthlyPrices[i]));
  const cheapestMonth = monthlyPrices[bestMonths[0] ?? 0];
  const displayMonth = selectedMonthIdx !== null ? monthlyPrices[selectedMonthIdx] : cheapestMonth;
  const chartColor = REC_COLORS[cheapestMonth.recommendation];

  const { polylinePoints, areaPath, dots, minPrice, maxPrice, minIdx, maxIdx } =
    buildSparkline(monthlyPrices);

  // x-axis label positions (every other month)
  const xAxisLabels = [0, 2, 4, 6, 8, 10].map((i) => ({
    x: (i / 11) * 400,
    label: monthLabel(monthlyPrices[i]),
  }));

  const gradId = `grad-${selectedIata}`;

  return (
    <div>
      {/* Region filter pills */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-4 scrollbar-none -mx-4 px-4">
        {REGION_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => handleRegionChange(f.key)}
            aria-pressed={regionFilter === f.key}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 ${
              regionFilter === f.key
                ? "bg-primary/15 border-primary/35 text-blue-400"
                : "bg-transparent border-border text-muted hover:text-fg hover:border-border/60"
            }`}
          >
            {lang === "fr" ? f.labelFr : f.labelEn}
          </button>
        ))}
      </div>

      {/* Destination pills */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-6 scrollbar-none -mx-4 px-4">
        {filteredDests.map((d) => (
          <button
            key={d.iata}
            onClick={() => setSelectedIata(d.iata)}
            aria-pressed={selectedIata === d.iata}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 ${
              selectedIata === d.iata
                ? "bg-primary/15 border-primary/35 text-blue-400"
                : "bg-transparent border-border text-muted hover:text-fg hover:border-border/60"
            }`}
          >
            {d.flag} {destinationCity(d, lang)}
          </button>
        ))}
      </div>

      {/* Chart card */}
      <div className="bg-surface border border-border rounded-2xl p-5">
        {/* Destination header */}
        <div className="flex items-center gap-2 mb-4">
          <span className="text-2xl">{selectedDest.flag}</span>
          <div>
            <div className="font-black text-fg text-base">{selectedCity}</div>
            <div className="text-xs text-muted">{selectedCountry} · {fromLabel}</div>
          </div>
        </div>

        {/* Hint text */}
        <p className="text-[11px] text-muted mb-1">
          {lang === "fr" ? "Cliquez sur un mois pour voir sa recommandation" : "Click a month to see its recommendation"}
        </p>

        {/* Sparkline SVG */}
        <div className="relative">
          <svg
            viewBox="0 0 400 90"
            className="w-full"
            style={{ height: "120px" }}
            aria-label={lang === "fr" ? `Graphique des prix pour ${selectedCity}` : `Price chart for ${selectedCity}`}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={chartColor} stopOpacity={0.25} />
                <stop offset="100%" stopColor={chartColor} stopOpacity={0} />
              </linearGradient>
            </defs>

            {/* Area fill */}
            <path d={areaPath} fill={`url(#${gradId})`} />

            {/* Line */}
            <polyline
              points={polylinePoints}
              fill="none"
              stroke={chartColor}
              strokeWidth={2}
              strokeLinejoin="round"
            />

            {/* Dots */}
            {dots.map((dot, i) => (
              <circle
                key={i}
                cx={dot.x}
                cy={dot.y}
                r={selectedMonthIdx === i ? 6 : dot.isBest || dot.isWorst ? 4 : 2.5}
                fill={dot.isBest ? "#10b981" : dot.isWorst ? "#ef4444" : chartColor}
                opacity={1}
                style={{ cursor: "pointer" }}
                onClick={() => setSelectedMonthIdx(i)}
              />
            ))}

            {/* Min price label */}
            <text
              x={dots[minIdx].x + (minIdx < 6 ? 6 : -6)}
              y={dots[minIdx].y - 5}
              textAnchor={minIdx < 6 ? "start" : "end"}
              fontSize={9}
              fill="#10b981"
              fontWeight="bold"
              fontFamily="sans-serif"
            >
              ${minPrice}
            </text>

            {/* Max price label */}
            <text
              x={dots[maxIdx].x + (maxIdx < 6 ? 6 : -6)}
              y={dots[maxIdx].y - 5}
              textAnchor={maxIdx < 6 ? "start" : "end"}
              fontSize={9}
              fill="#ef4444"
              fontWeight="bold"
              fontFamily="sans-serif"
            >
              ${maxPrice}
            </text>

            {/* X-axis month labels */}
            {xAxisLabels.map(({ x, label }) => (
              <text
                key={label}
                x={x}
                y={88}
                textAnchor="middle"
                fontSize={8}
                fill="#64748b"
                fontFamily="sans-serif"
              >
                {label}
              </text>
            ))}
          </svg>
        </div>

        {/* Best / worst month badges */}
        <div className="flex gap-3 mt-3 flex-wrap">
          <div className="flex items-center gap-1.5 bg-success/10 border border-success/25 rounded-lg px-3 py-1.5">
            <span className="text-success text-xs font-bold">✓</span>
            <span className="text-success text-xs font-semibold">{bestMonthLabels.join(" · ")}</span>
          </div>
          <div className="flex items-center gap-1.5 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-1.5">
            <span className="text-red-400 text-xs font-bold">✕</span>
            <span className="text-red-400 text-xs font-semibold">{worstMonthLabels.join(" · ")}</span>
          </div>
        </div>

        {/* Xalifly note */}
        <div
          className="mt-3 rounded-xl px-4 py-3 text-xs"
          style={{
            backgroundColor: `${REC_COLORS[displayMonth.recommendation]}15`,
            border: `1px solid ${REC_COLORS[displayMonth.recommendation]}30`,
          }}
        >
          <TipIcon className="mr-1 inline h-4 w-4 align-[-2px]" />
          <span className="font-bold text-muted mr-1">
            {selectedMonthIdx !== null
              ? monthLabel(displayMonth)
              : (lang === "fr" ? "Meilleur mois" : "Best month")}
            {" "}—
          </span>
          {lang === "fr" ? (
            <span className="text-muted">
              En{" "}
              <strong style={{ color: REC_COLORS[displayMonth.recommendation] }}>
                {monthLabel(displayMonth)}
              </strong>
              , vos miles valent{" "}
              <strong style={{ color: REC_COLORS[displayMonth.recommendation] }}>
                {displayMonth.cpm.toFixed(1)}¢/mile
              </strong>{" "}
              →{" "}
              <strong style={{ color: REC_COLORS[displayMonth.recommendation] }}>
                {recLabels[displayMonth.recommendation]}
              </strong>
            </span>
          ) : (
            <span className="text-muted">
              In{" "}
              <strong style={{ color: REC_COLORS[displayMonth.recommendation] }}>
                {monthLabel(displayMonth)}
              </strong>
              , your miles are worth{" "}
              <strong style={{ color: REC_COLORS[displayMonth.recommendation] }}>
                {displayMonth.cpm.toFixed(1)}¢/mile
              </strong>{" "}
              →{" "}
              <strong style={{ color: REC_COLORS[displayMonth.recommendation] }}>
                {recLabels[displayMonth.recommendation]}
              </strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
