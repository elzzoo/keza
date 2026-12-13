"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import type { PriceAlert } from "@/lib/alerts";
import { trackAlertDeleted } from "@/lib/analytics";
import { PushAlertButton } from "@/components/PushAlertButton";
import { ReferralCard } from "@/components/ReferralCard";
import { MilesValueScore } from "@/components/MilesValueScore";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useProfile } from "@/hooks/useProfile";
import { useProAccess } from "@/hooks/useProAccess";

// ─── Email localStorage key ───────────────────────────────────────────────────

const EMAIL_STORAGE_KEY = "keza:alertes:email";
const TOKEN_STORAGE_KEY = "keza:alertes:token";

// ─── Cabin labels ─────────────────────────────────────────────────────────────

const CABIN_LABELS_FR: Record<string, string> = {
  economy: "Économique",
  premium: "Premium Éco",
  business: "Business",
  first: "Première",
};

const CABIN_LABELS_EN: Record<string, string> = {
  economy: "Economy",
  premium: "Premium Eco",
  business: "Business",
  first: "First",
};

// ─── Frequency badge + selector ───────────────────────────────────────────────

function BellIcon({ className = "h-7 w-7" }: { className?: string }) {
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

function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="m5 12.5 4.2 4L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FrequencyIcon({ freq, className = "h-3.5 w-3.5" }: { freq?: string; className?: string }) {
  if (freq === "daily" || freq === "weekly") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
        <rect x="4" y="5.5" width="16" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <path d="M8 3.5v4M16 3.5v4M4 10h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        {freq === "weekly" && <path d="M8 14h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="m13 2-7 12h5l-1 8 8-13h-5l0-7Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FrequencyBadge({ freq }: { freq?: string }) {
  const title = freq === "daily" ? "Daily digest" : freq === "weekly" ? "Weekly digest" : "Instant";
  const color = freq === "daily" ? "text-blue-500" : freq === "weekly" ? "text-amber-500" : "text-emerald-500";
  return (
    <span title={title} className={color}>
      <FrequencyIcon freq={freq} />
    </span>
  );
}

function FrequencySelector({
  alertId,
  current,
  token,
  onChange,
}: {
  alertId: string;
  current: string;
  token: string;
  onChange: (freq: "instant" | "daily" | "weekly") => void;
}) {
  const [updating, setUpdating] = useState(false);

  async function handleChange(freq: "instant" | "daily" | "weekly") {
    if (updating || freq === current) return;
    setUpdating(true);
    try {
      const res = await fetch("/api/alerts", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ id: alertId, notifFrequency: freq }),
      });
      if (res.ok) onChange(freq);
      else {
        console.error("[FrequencySelector] PATCH failed:", res.status);
      }
    } catch (err) {
      console.error("[FrequencySelector] PATCH error:", err);
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="flex gap-1 mt-2">
      {(["instant", "daily", "weekly"] as const).map((f) => (
        <button
          key={f}
          type="button"
          disabled={updating}
          onClick={() => handleChange(f)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium border transition-colors disabled:opacity-40 ${
            current === f
              ? "bg-primary/20 border-primary/50 text-primary"
              : "bg-surface border-border text-subtle hover:border-primary/30"
          }`}
        >
          <FrequencyIcon freq={f} />
          {f === "instant" ? "Instant" : f === "daily" ? "Daily" : "Weekly"}
        </button>
      ))}
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string, lang: "fr" | "en"): string {
  return new Date(iso).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function progressPct(alert: PriceAlert): number {
  const current = alert.lastPrice ?? alert.basePrice;
  const range = alert.basePrice - alert.targetPrice;
  if (range <= 0) return 100;
  const drop = alert.basePrice - current;
  return Math.min(100, Math.max(0, Math.round((drop / range) * 100)));
}

// ─── Component ────────────────────────────────────────────────────────────────

export function AlertesClient({ initialLang = "fr" }: { initialLang?: "fr" | "en" }) {
  const { profile } = useProfile();
  const { isActive: hasProAccess } = useProAccess();
  const [lang, setLang] = useState<"fr" | "en">(initialLang);
  const [email, setEmail] = useState("");
  const [alerts, setAlerts] = useState<PriceAlert[] | null>(null);
  const [manageToken, setManageToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [accessNotice, setAccessNotice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [alertFreqs, setAlertFreqs] = useState<Record<string, "instant" | "daily" | "weekly">>({});
  const fr = lang === "fr";

  const cabinLabels = fr ? CABIN_LABELS_FR : CABIN_LABELS_EN;
  const homeHref = fr ? "/" : "/en";
  const proHref = fr ? "/pro" : "/en/pro";
  const dealsHref = fr ? "/deals" : "/en/deals";

  const fetchAlerts = useCallback(async (emailArg: string, tokenArg: string) => {
    const normalizedEmail = emailArg.trim().toLowerCase();
    if (!normalizedEmail || !tokenArg) return;
    setLoading(true);
    setFetchError(false);
    setNotice(null);
    setAccessNotice(null);
    setAlerts(null);
    try {
      const res = await fetch(
        `/api/alerts?email=${encodeURIComponent(normalizedEmail)}`,
        {
          headers: {
            "Authorization": `Bearer ${tokenArg}`
          }
        }
      );
      if (res.status === 401) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setManageToken("");
        setAccessNotice(initialLang === "fr"
          ? "Ce lien de gestion n'est plus valide. Demande un nouveau lien ci-dessous."
          : "This management link is no longer valid. Request a new link below.");
        return;
      }
      if (!res.ok) {
        console.error(`[AlertesClient] fetchAlerts failed with status ${res.status}`);
        throw new Error(`HTTP ${res.status}`);
      }
      const data: { alerts: PriceAlert[] } = await res.json();
      if (!Array.isArray(data.alerts)) throw new Error("Unexpected payload");
      setAlerts(data.alerts.filter((a) => a.active));
      localStorage.setItem(EMAIL_STORAGE_KEY, normalizedEmail);
      localStorage.setItem(TOKEN_STORAGE_KEY, tokenArg);
    } catch (err) {
      console.error("[AlertesClient] fetchAlerts error:", err);
      setFetchError(true);
    } finally {
      setLoading(false);
    }
  }, [initialLang]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlEmail = params.get("email");
    const urlToken = params.get("token");
    if (urlEmail && urlToken) {
      const normalizedEmail = urlEmail.trim().toLowerCase();
      params.delete("email");
      params.delete("token");
      const nextQuery = params.toString();
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`
      );
      setEmail(normalizedEmail);
      setManageToken(urlToken);
      fetchAlerts(normalizedEmail, urlToken);
      return;
    }

    const saved = localStorage.getItem(EMAIL_STORAGE_KEY);
    const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (saved && savedToken) {
      setEmail(saved);
      setManageToken(savedToken);
      fetchAlerts(saved, savedToken);
    }
  }, [fetchAlerts]);

  async function handleFetch(e: React.FormEvent) {
    e.preventDefault();
    if (!email || loading) return;
    const normalizedEmail = email.trim().toLowerCase();
    setLoading(true);
    setFetchError(false);
    setNotice(null);
    setAccessNotice(null);
    try {
      const res = await fetch("/api/alerts/manage-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setAlerts(null);
      setNotice(fr
        ? "Lien envoyé à cet email. Vérifiez vos alertes existantes ou créez-en une nouvelle depuis la recherche."
        : "Check your email for the management link. Create a new alert from search results.");
      localStorage.setItem(EMAIL_STORAGE_KEY, normalizedEmail);
    } catch (err) {
      console.error("[AlertesClient] handleFetch error:", err);
      setFetchError(true);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    if (deletingId) return;
    const alertToDelete = alerts?.find((a) => a.id === id);
    setDeletingId(id);
    try {
      setDeleteError(null);
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch(
        `/api/alerts?id=${encodeURIComponent(id)}&email=${encodeURIComponent(normalizedEmail)}`,
        {
          method: "DELETE",
          headers: {
            "Authorization": `Bearer ${manageToken}`
          }
        }
      );
      if (res.ok) {
        if (alertToDelete) {
          trackAlertDeleted({ from: alertToDelete.from, to: alertToDelete.to, cabin: alertToDelete.cabin });
        }
        setAlerts((prev) => {
          const next = prev?.filter((a) => a.id !== id) ?? null;
          if (next !== null && next.length === 0) {
            localStorage.removeItem(EMAIL_STORAGE_KEY);
            localStorage.removeItem(TOKEN_STORAGE_KEY);
            setManageToken("");
          }
          return next;
        });
      } else {
        console.error("[AlertesClient] DELETE failed:", res.status);
        setDeleteError(fr ? "Erreur lors de la suppression." : "Deletion failed.");
      }
    } catch (err) {
      console.error("[AlertesClient] handleDelete error:", err);
      setDeleteError(fr ? "Erreur lors de la suppression." : "Deletion failed.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-bg flex flex-col">
      <Header lang={lang} onLangChange={setLang} />

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 pb-12">
        {/* Hero */}
        <div className="pt-8 pb-6">
          <div className="flex items-center gap-3 mb-2">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <BellIcon />
            </span>
            <h1 className="text-2xl font-black text-fg">
              {fr ? "Mes alertes prix" : "My price alerts"}
            </h1>
          </div>
          <p className="text-sm text-muted">
            {fr
              ? "Saisissez votre email pour recevoir un lien sécurisé de gestion."
              : "Enter your email to receive a secure management link."}
          </p>
        </div>

        {/* Push notifications opt-in */}
        <ErrorBoundary lang={lang} fallback={<div className="text-xs text-red-400 mb-4">Failed to load push notifications</div>}>
          <PushAlertButton lang={lang} email={email} token={manageToken} />
        </ErrorBoundary>

        {/* Multi-passenger selector (gated) */}
        <div className="mt-6 mb-8">
          {hasProAccess ? (
            <div>
              <label className="block text-sm font-semibold text-fg mb-2">
                {fr ? "Nombre de passagers" : "Number of passengers"}
              </label>
              <select name="passengers" defaultValue="1" className="w-full bg-surface border border-border rounded-xl px-3 py-2.5 text-sm text-fg focus:outline-none focus:border-primary/50 transition-colors">
                <option value="1">1 {fr ? "passager" : "passenger"}</option>
                <option value="2">2 {fr ? "passagers" : "passengers"}</option>
                <option value="3">3 {fr ? "passagers" : "passengers"}</option>
                <option value="4">4 {fr ? "passagers" : "passengers"}</option>
              </select>
            </div>
          ) : (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 mb-4">
              <p className="text-sm text-amber-800 font-semibold mb-2">
                {fr ? "Alertes multi-passagers (Pro uniquement)" : "Multi-passenger alerts (Pro only)"}
              </p>
              <p className="text-xs text-amber-700 mb-3">
                {fr
                  ? "Configurez des alertes pour 2, 3 ou 4 passagers avec Xalifly Pro."
                  : "Configure alerts for 2, 3, or 4 passengers with Xalifly Pro."}
              </p>
              <Link
                href={proHref}
                className="inline-block text-sm text-amber-700 font-bold underline"
              >
                {fr ? "Passer à Xalifly Pro →" : "Upgrade to Xalifly Pro →"}
              </Link>
            </div>
          )}
        </div>

        {/* Email form */}
        <form onSubmit={handleFetch} className="flex gap-2 mt-4 mb-8">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={fr ? "ton@email.com" : "your@email.com"}
            className="flex-1 bg-surface border border-border rounded-xl px-3 py-2.5 text-sm text-fg placeholder:text-subtle focus:outline-none focus:border-primary/50 transition-colors"
          />
          <button
            type="submit"
            disabled={loading || !email.trim()}
            className="bg-primary hover:bg-primary/90 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-all disabled:opacity-50 whitespace-nowrap"
          >
            {loading
              ? fr ? "Chargement…" : "Loading…"
              : fr ? "Recevoir le lien →" : "Send link →"}
          </button>
        </form>

        {notice && (
          <p className="mb-4 inline-flex items-start gap-2 text-sm text-success">
            <CheckIcon className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>{notice}</span>
          </p>
        )}

        {accessNotice && <p className="mb-4 text-sm text-amber-600">{accessNotice}</p>}

        {/* Error */}
        {fetchError && (
          <p className="text-sm text-red-400 mb-4">
            {fr ? "Erreur de chargement, réessaie." : "Loading error, please retry."}
          </p>
        )}

        {/* Results */}
        {alerts !== null && (
          alerts.length === 0 ? (
            <div className="py-8 space-y-6">
              <div className="text-center space-y-3">
                <p className="text-muted text-sm">
                  {fr
                    ? `Aucune alerte active pour ${email.trim().toLowerCase()}.`
                    : `No active alerts for ${email.trim().toLowerCase()}.`}
                </p>
                <Link
                  href={homeHref}
                  className="inline-block text-sm text-primary hover:underline"
                >
                  {fr ? "Rechercher un vol →" : "Search a flight →"}
                </Link>
                <Link href={dealsHref} className="inline-block text-sm text-muted hover:text-primary hover:underline">
                  {fr ? "Voir les deals du moment →" : "Browse current deals →"}
                </Link>
              </div>
              {/* Show referral even with 0 alerts — users can still earn credits */}
              {manageToken && (
                <ErrorBoundary lang={lang} fallback={<div className="text-xs text-red-400">Failed to load referral</div>}>
                  <ReferralCard email={email} token={manageToken} lang={lang} />
                </ErrorBoundary>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted mb-2">
                {alerts.length} {fr ? "alerte(s) active(s)" : "active alert(s)"}
              </p>
              {!hasProAccess && alerts.length >= 3 && (
                <div className="rounded-lg border border-primary/25 bg-primary/10 p-4">
                  <p className="text-sm font-semibold text-fg">
                    {fr ? "Limite gratuite atteinte" : "Free alert limit reached"}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {fr
                      ? "Vous surveillez déjà 3 routes. Xalifly Pro débloque les alertes illimitées et les alertes multi-passagers."
                      : "You are already tracking 3 routes. Xalifly Pro unlocks unlimited alerts and multi-passenger alerts."}
                  </p>
                  <Link
                    href={proHref}
                    className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
                  >
                    {fr ? "Débloquer Xalifly Pro →" : "Unlock Xalifly Pro →"}
                  </Link>
                </div>
              )}
              {deleteError && (
                <p className="text-xs text-red-400 mb-2">{deleteError}</p>
              )}
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="bg-surface border border-border rounded-2xl p-4 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-fg text-sm">
                        {alert.from} → {alert.to}
                      </span>
                      <span className="text-[11px] text-muted bg-surface-2 px-2 py-0.5 rounded-lg">
                        {cabinLabels[alert.cabin] ?? alert.cabin}
                      </span>
                      <FrequencyBadge freq={alertFreqs[alert.id] ?? alert.notifFrequency} />
                    </div>
                    <FrequencySelector
                      alertId={alert.id}
                      current={alertFreqs[alert.id] ?? alert.notifFrequency ?? "instant"}
                      token={manageToken}
                      onChange={(freq) => setAlertFreqs((prev) => ({ ...prev, [alert.id]: freq }))}
                    />
                    <p className="text-xs text-muted">
                      {fr ? "Alerte si prix <" : "Alert if price <"}{" "}
                      <span className="text-success font-bold">
                        ${alert.targetPrice}
                      </span>
                    </p>
                    <p className="text-[11px] text-subtle">
                      {fr ? "Créée le" : "Created"}{" "}
                      {formatDate(alert.createdAt, lang)}
                    </p>
                    {/* Progress towards target */}
                    <div className="mt-2">
                      {alert.lastPrice !== undefined && (
                        <p className="text-xs text-subtle mb-1">
                          {fr ? "Prix actuel :" : "Current price:"}{" "}
                          <span className={`font-bold ${alert.lastPrice <= alert.targetPrice ? "text-success" : "text-fg"}`}>
                            ${alert.lastPrice}
                          </span>
                          {alert.lastPrice <= alert.targetPrice && (
                            <span className="ml-1 inline-flex items-center gap-1 text-success text-[10px]">
                              <CheckIcon className="h-3 w-3" />
                              {fr ? "Seuil atteint" : "Target reached"}
                            </span>
                          )}
                        </p>
                      )}
                      <div className="w-full bg-[#0a0a0f] rounded-full h-1.5 overflow-hidden">
                        <div
                          className="h-1.5 rounded-full transition-all"
                          style={{
                            width: `${progressPct(alert)}%`,
                            background: progressPct(alert) >= 80 ? "#10b981" : progressPct(alert) >= 50 ? "#f59e0b" : "#3b82f6",
                          }}
                        />
                      </div>
                      <p className="text-[10px] text-subtle mt-0.5">
                        {progressPct(alert)}% {fr ? "vers l'objectif" : "to target"} · ref. ${alert.basePrice}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDelete(alert.id)}
                    disabled={deletingId === alert.id}
                    aria-label={fr
                      ? `Supprimer l'alerte ${alert.from} → ${alert.to}`
                      : `Delete alert ${alert.from} → ${alert.to}`}
                    className="flex-shrink-0 text-muted hover:text-red-400 transition-colors text-lg disabled:opacity-40 pt-0.5"
                  >
                    {deletingId === alert.id ? "…" : "✕"}
                  </button>
                </div>
              ))}
            </div>
          )
        )}

        {/* Miles value score + Referral card — shown when alerts are loaded */}
        {alerts !== null && email && manageToken && (
          <div className="mt-6 space-y-4">
            <ErrorBoundary lang={lang} fallback={<div className="text-xs text-red-400">Failed to load miles score</div>}>
              <MilesValueScore savedPrograms={profile?.programs} lang={lang} />
            </ErrorBoundary>
            <ErrorBoundary lang={lang} fallback={<div className="text-xs text-red-400">Failed to load referral</div>}>
              <ReferralCard email={email} token={manageToken} lang={lang} />
            </ErrorBoundary>
          </div>
        )}
      </main>

      <Footer lang={lang} />
    </div>
  );
}
