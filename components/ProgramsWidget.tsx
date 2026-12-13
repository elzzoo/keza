"use client";

import Link from "next/link";

import { PROGRAMS } from "@/data/programs";
import { trackProgramClick } from "@/lib/analytics";
import { useProfile } from "@/hooks/useProfile";
import { BANK_CURRENCIES } from "@/lib/userProfile";
import { formatOldestMilesReviewShort } from "@/lib/milesReview";

interface Props {
  lang: "fr" | "en";
}

const L = {
  fr: { title: "Top programmes", seeAll: "Voir tout →", score: "Score Xalifly", updatedPrefix: "Miles revus", balances: "💳 Mes soldes", miles: "miles", pts: "pts" },
  en: { title: "Top programs",   seeAll: "See all →",   score: "Xalifly Score", updatedPrefix: "Miles reviewed", balances: "💳 My balances", miles: "miles", pts: "pts" },
};

const TOP5 = PROGRAMS.slice(0, 5);

export function ProgramsWidget({ lang }: Props) {
  const t = L[lang];
  const latestReview = formatOldestMilesReviewShort(lang);
  const { profile, setBalances, setBankPoints } = useProfile();
  const programsPath = lang === "fr" ? "/programmes" : "/en/programmes";

  return (
    <div className="bg-surface border border-border rounded-2xl p-4" data-programs-widget="">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-base">🏆</span>
          <span className="text-xs font-bold text-muted uppercase tracking-wider">{t.title}</span>
        </div>
        <Link
          href={programsPath}
          className="text-xs text-primary font-semibold hover:text-primary/80 transition-colors"
        >
          {t.seeAll}
        </Link>
      </div>

      {/* Programs list */}
      <div className="space-y-2">
        {TOP5.map((program, index) => (
          <a
            key={program.id}
            href={`${programsPath}#${program.id}`}
            onClick={() => trackProgramClick({ id: program.id, name: program.name })}
            className="flex items-center gap-3 p-2 rounded-xl hover:bg-surface-2 transition-colors group cursor-pointer"
          >
            {/* Rank */}
            <span className="flex-shrink-0 w-5 text-center text-xs font-black text-muted">
              #{index + 1}
            </span>

            {/* Flag + name */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm">{program.flag}</span>
                <span className="text-xs font-bold text-fg truncate">{program.name}</span>
              </div>
              <p className="text-[10px] text-muted truncate mt-0.5">
                {lang === "fr" ? program.bestUseFr : program.bestUse}
              </p>
            </div>

            {/* Score */}
            <div className="flex-shrink-0 text-right">
              <span className="text-sm font-black text-primary">{program.score}</span>
              <span className="text-[10px] text-muted">/100</span>
            </div>
          </a>
        ))}
      </div>

      {/* Footer */}
      <p className="text-[10px] text-muted mt-3 pt-3 border-t border-border/50">
        {t.updatedPrefix} · {latestReview}
      </p>

      {/* Mes soldes — balance inputs */}
      {profile && (
        <>
          <div className="border-t border-border my-3" />

          <p className="text-sm font-semibold text-fg mt-4 mb-2">{t.balances}</p>

          {/* Per-program balances */}
          <div className="space-y-2">
            {profile.programs.map((prog) => (
              <div key={prog} className="flex items-center gap-2">
                <span className="flex-1 text-xs text-fg truncate">{prog}</span>
                <input
                  type="number"
                  aria-label={`${prog} (${t.miles})`}
                  min="0"
                  step="1000"
                  defaultValue={profile.balances[prog] || ""}
                  onBlur={(e) =>
                    setBalances({ ...profile.balances, [prog]: Number(e.target.value) || 0 })
                  }
                  className="bg-surface-2 border border-border rounded px-2 py-1 w-20 text-right text-sm text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
                />
                <span className="text-xs text-muted">{t.miles}</span>
              </div>
            ))}
          </div>

          {/* Bank transfer currencies */}
          {BANK_CURRENCIES.length > 0 && (
            <div className="mt-3 space-y-2">
              {BANK_CURRENCIES.map((bank) => (
                <div key={bank.key} className="flex items-center gap-2">
                  <span className="flex-1 text-xs text-fg truncate">{bank.label}</span>
                  <input
                    type="number"
                    aria-label={`${bank.label} (${t.pts})`}
                    min="0"
                    step="1000"
                    defaultValue={profile.bankPoints[bank.key] || ""}
                    onBlur={(e) =>
                      setBankPoints({
                        ...profile.bankPoints,
                        [bank.key]: Number(e.target.value) || 0,
                      })
                    }
                    className="bg-surface-2 border border-border rounded px-2 py-1 w-20 text-right text-sm text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
                  />
                  <span className="text-xs text-muted">{t.pts}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
