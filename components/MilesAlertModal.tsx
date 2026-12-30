"use client";

import { useState } from "react";
import { toast } from "sonner";

interface MilesAlertModalProps {
  route: string; // "SIN-LAX"
  program: string; // "Singapore KrisFlyer"
  currentCpp: number; // Current value per mile/point in cents
  onClose: () => void;
  lang?: "fr" | "en";
}

const L = {
  fr: {
    title: "Alerte de valorisation des miles",
    close: "Fermer",
    email: "Votre email",
    cppLabel: "Seuil par mile",
    cppHint: "Alerte si la valeur de référence est ≤",
    submit: "Créer l'alerte",
    submitting: "Création…",
    success: "Demande reçue. Pour modifier une alerte existante, demandez un lien depuis Alertes de valorisation des miles.",
    error: "Erreur, réessayez.",
    routeLabel: "Route",
    programLabel: "Programme",
  },
  en: {
    title: "Miles valuation alert",
    close: "Close",
    email: "Your email",
    cppLabel: "Threshold per mile",
    cppHint: "Alert when the reference value is ≤",
    submit: "Create alert",
    submitting: "Creating…",
    success: "Request received. To change an existing alert, request a link from Miles valuation alerts.",
    error: "Error, please retry.",
    routeLabel: "Route",
    programLabel: "Program",
  },
};

function BellIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path
        d="M18 9.8c0-3.4-2.4-5.8-6-5.8S6 6.4 6 9.8v3.9L4.5 16h15L18 13.7V9.8Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M10 19a2.2 2.2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function RouteIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="M4 17 20 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="m9 14-3.7-2.2 1.3-1.2 5 1.8M15 10l1 5.2 1.5-1.1-.1-4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MilesAlertModal({
  route,
  program,
  currentCpp,
  onClose,
  lang = "fr",
}: MilesAlertModalProps) {
  const t = L[lang];
  const [email, setEmail] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("keza:alertes:email") ?? "" : ""
  );
  const [thresholdCpp, setThresholdCpp] = useState(Math.round(currentCpp * 0.9 * 100) / 100);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast.error(t.email);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/miles-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.toLowerCase().trim(),
          route,
          program,
          thresholdCpp,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        toast.error(err.error || t.error);
        return;
      }

      toast.success(t.success);
      localStorage.setItem("keza:alertes:email", email.toLowerCase().trim());
      onClose();
    } catch {
      toast.error(t.error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-surface rounded-2xl p-6 w-full max-w-sm border border-border shadow-2xl">
        <div className="flex items-start justify-between mb-4">
          <h3 className="flex items-center gap-2 text-lg font-bold text-fg">
            <BellIcon className="h-5 w-5 text-amber-400" />
            {t.title}
          </h3>
          <button
            onClick={onClose}
            className="text-muted hover:text-fg text-2xl leading-none"
            aria-label={t.close}
          >
            ×
          </button>
        </div>

        {/* Route and program info */}
        <div className="bg-card rounded-xl p-3 mb-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center flex-shrink-0">
            <RouteIcon />
          </div>
          <div className="flex-1">
            <div className="text-xs text-muted">{t.routeLabel}</div>
            <div className="font-semibold text-fg">{route}</div>
            <div className="text-xs text-muted mt-1">{t.programLabel}</div>
            <div className="font-semibold text-amber-400">{program}</div>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Email input */}
          <div>
            <label className="block text-sm font-medium text-fg mb-2">
              {t.email}
            </label>
            <input
              aria-label="E-mail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-4 py-2.5 rounded-xl bg-card border border-border text-fg placeholder-muted text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            />
          </div>

          {/* CPP slider */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-fg">
                {t.cppLabel}
              </label>
              <span className="text-sm font-bold text-amber-400">
                {thresholdCpp.toFixed(2)}¢
              </span>
            </div>
            <input
              aria-label={lang === "fr" ? "Seuil en cents par mile" : "Threshold in cents per mile"}
              type="range"
              min="0.1"
              max="10"
              step="0.1"
              value={thresholdCpp}
              onChange={(e) => setThresholdCpp(parseFloat(e.target.value))}
              className="w-full h-2 bg-card rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
            <p className="text-xs text-muted/60 mt-2">
              {t.cppHint} {thresholdCpp.toFixed(2)}¢/mile
            </p>
          </div>

          {/* Buttons */}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-border text-fg hover:bg-surface-2 transition-colors font-medium text-sm"
            >
              {t.close}
            </button>
            <button
              type="submit"
              disabled={loading || !email}
              className="flex-1 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? t.submitting : t.submit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
