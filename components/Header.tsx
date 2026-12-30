"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { CurrencyPicker } from "./CurrencyPicker";
import { ThemeToggle } from "./ThemeToggle";
import { AuthButton } from "@/components/AuthButton";
import { localizedPath } from "@/lib/localizedPath";

interface Props {
  lang: "fr" | "en";
  onLangChange?: (l: "fr" | "en") => void;
}

const NAV = {
  fr: [
    { label: "Comment ça marche", href: "/#how" },
    { label: "Deals", href: "/deals" },
    { label: "Calculateur", href: "/calculateur" },
    { label: "Alertes", href: "/alertes" },
    { label: "Programmes", href: "/programmes" },
    { label: "Entreprises", href: "/entreprises" },
  ],
  en: [
    { label: "How it works", href: "/en/#how" },
    { label: "Deals", href: "/en/deals" },
    { label: "Calculator", href: "/en/calculateur" },
    { label: "Alerts", href: "/en/alertes" },
    { label: "Programs", href: "/en/programmes" },
    { label: "Business", href: "/en/entreprises" },
  ],
};

const SECONDARY_NAV = {
  fr: [
    { label: "Mon profil", href: "/profil" },
    { label: "Mon compte", href: "/compte" },
    { label: "Alertes de valorisation des miles", href: "/miles-alerts" },
    { label: "Carte", href: "/carte" },
    { label: "Prix par mois", href: "/prix" },
  ],
  en: [
    { label: "My profile", href: "/en/profile" },
    { label: "Miles valuation alerts", href: "/en/miles-alerts" },
    { label: "Destination map", href: "/en/carte" },
    { label: "Monthly prices", href: "/en/prix" },
  ],
};

function ProIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="m12 3 7 6-7 12L5 9l7-6Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M5 9h14M9 9l3 12 3-12M9 9l3-6 3 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Header({ lang, onLangChange }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();
  const nav = NAV[lang];
  const secondaryNav = SECONDARY_NAV[lang];
  const qualityBadgeTitle = lang === "fr"
    ? "Prix cash : tarifs fournisseurs ou caches, à confirmer avant réservation · Valeurs miles : estimations"
    : "Cash fares: supplier prices or cached fares, confirm before booking · Miles values: estimates";

  return (
    <header className="sticky top-0 z-50 bg-bg/95 backdrop-blur-md border-b border-border">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center gap-4">
        {/* Logo */}
        <Link href={lang === "en" ? "/en" : "/"} className="flex items-center gap-2 flex-shrink-0">
          <span className="font-black text-xl tracking-tight leading-none">
            <span className="text-primary">Xali</span>
            <span className="text-fg">fly</span>
          </span>
          <span className="hidden sm:block xl:hidden 2xl:block text-[11px] text-muted font-medium border-l border-border pl-2 ml-0.5 min-w-0 overflow-hidden">
            {lang === "fr" ? "Cash ou Miles ?" : "Cash or Miles?"}
          </span>
        </Link>

        {/* Nav — desktop (shown only on xl and up, 1280px+) */}
        <nav className="hidden xl:flex items-center gap-1 flex-1 min-w-0 overflow-auto scrollbar-hide">
          {nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="px-3 py-1.5 rounded-lg text-sm text-muted hover:text-fg hover:bg-surface-2 transition-all duration-150 font-medium whitespace-nowrap flex-shrink-0"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 ml-auto flex-shrink-0">
          <span
            title={qualityBadgeTitle}
            aria-label={qualityBadgeTitle}
            className="hidden sm:flex flex-col items-start px-2.5 py-1 rounded-full bg-surface-2 border border-border cursor-help"
          >
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-muted flex-shrink-0" />
              <span className="text-[10px] font-semibold text-muted leading-none">
                {lang === "fr" ? "Cash · indicatif" : "Cash · indicative"}
              </span>
            </span>
            <span className="text-[9px] text-muted/70 leading-none mt-0.5 pl-3">
              {lang === "fr" ? "Miles · estimés" : "Miles · estimated"}
            </span>
          </span>

          {/* Pro upgrade CTA — small persistent pill */}
          <Link
            href={lang === "en" ? "/en/pro" : "/pro"}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-[11px] font-bold text-amber-400 hover:bg-amber-500/20 transition-colors"
          >
            <ProIcon />
            Pro
          </Link>

          {/* Currency picker */}
          <CurrencyPicker />

          {/* Auth button */}
          <AuthButton lang={lang} />

          {/* Profile link */}
          <Link
            href={lang === "en" ? "/en/profile" : "/profil"}
            title={lang === "en" ? "My profile" : "Mon profil"}
            className="hidden sm:flex w-8 h-8 items-center justify-center rounded-lg border border-border bg-surface-2 text-muted hover:text-fg hover:border-primary/40 transition-all"
            aria-label={lang === "en" ? "My profile" : "Mon profil"}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
          </Link>

          {/* Theme toggle */}
          <ThemeToggle />

          {/* Lang toggle */}
          <div className="flex items-center rounded-lg border border-border bg-surface-2 p-0.5">
            {(["fr", "en"] as const).map((l) => (
              <button
                key={l}
                onClick={() => {
                  if (l === lang) return;
                  if (onLangChange) {
                    document.documentElement.lang = l;
                    onLangChange(l);
                    return;
                  }
                  const target = localizedPath(window.location.pathname, l);
                  router.push(`${target}${window.location.search}${window.location.hash}`);
                }}
                className={clsx(
                  "px-2.5 py-1 rounded-md text-xs font-bold uppercase transition-all duration-150",
                  lang === l
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-muted hover:text-fg"
                )}
              >
                {l}
              </button>
            ))}
          </div>

          {/* Mobile menu button */}
          <button
            className="xl:hidden p-1.5 rounded-lg border border-border text-muted hover:text-fg hover:bg-surface-2 transition-all"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Menu"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              {menuOpen
                ? <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                : <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              }
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile nav */}
      {menuOpen && (
        <div className="xl:hidden border-t border-border bg-surface px-4 py-3">
          <div className="grid gap-1">
            {nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="block px-3 py-3 rounded-lg text-sm text-muted hover:text-fg hover:bg-surface-2 transition-all font-medium"
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="mt-3 border-t border-border/70 pt-3">
            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-muted/70">
              {lang === "fr" ? "Outils" : "Tools"}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {secondaryNav.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg border border-border bg-bg px-3 py-2 text-xs font-semibold text-muted hover:border-primary/30 hover:text-fg transition-all"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
