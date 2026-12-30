"use client";

import { useMemo } from "react";
import { useDeals } from "@/hooks/useDeals";

interface Props {
  lang: "fr" | "en";
  onDealClick?: (from: string, to: string) => void;
  formatPrice?: (usd: number) => string;
}

const L = {
  fr: {
    label:  "Repère du mois",
    from:   "à partir de",
    cta:    "Voir ce vol →",
    cash:   "prix cash indicatif",
  },
  en: {
    label:  "Monthly low",
    from:   "from",
    cta:    "See this flight →",
    cash:   "indicative cash price",
  },
};

function DealTagIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="M20.59 13.41 13.42 20.6a2 2 0 0 1-2.83 0L3 13V4h9l8.59 8.59a2 2 0 0 1 0 2.82Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M7.5 7.5h.01" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function CheapestRouteBanner({ lang, onDealClick, formatPrice }: Props) {
  const t = L[lang];
  const fmt = formatPrice ?? ((usd: number) => `$${Math.round(usd)}`);
  const { deals, loading } = useDeals();

  const deal = useMemo(
    () => deals.filter(d => d.cashPrice > 0).sort((a, b) => a.cashPrice - b.cashPrice)[0] ?? null,
    [deals]
  );

  if (!loading && !deal) return null;

  if (loading || !deal) {
    return (
      <div className="w-full h-12 bg-surface rounded-2xl animate-pulse border border-success/10" />
    );
  }

  return (
    <button
      onClick={() => onDealClick?.(deal.from, deal.to)}
      className="w-full text-left group relative overflow-hidden rounded-2xl border border-success/25 bg-gradient-to-r from-success/5 to-surface hover:from-success/10 transition-all duration-200"
    >
      <div className="relative px-4 py-3 flex items-center gap-3">
        {/* Icon + label */}
        <div className="flex-shrink-0 flex flex-col items-center gap-1">
          <DealTagIcon className="h-4 w-4 text-success" />
        </div>

        {/* Route */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <span className="text-base">{deal.fromFlag}</span>
            <span>{deal.from}</span>
            <span>→</span>
            <span>{deal.to}</span>
            <span className="text-base">{deal.toFlag}</span>
            <span className="ml-1 px-1.5 py-0.5 rounded-full bg-success/10 text-success text-[10px] font-semibold border border-success/20 whitespace-nowrap">
              {t.label}
            </span>
          </div>
          <div className="text-xs text-muted mt-0.5">{deal.program} · {t.cash}</div>
        </div>

        {/* Price */}
        <div className="flex-shrink-0 text-right">
          <div className="text-xs text-muted/60">{t.from}</div>
          <div className="font-black text-success text-lg leading-tight">
            {fmt(deal.cashPrice)}
          </div>
        </div>

        {/* Arrow */}
        <div className="flex-shrink-0 text-success/40 group-hover:text-success group-hover:translate-x-1 transition-all text-base">→</div>
      </div>
    </button>
  );
}
