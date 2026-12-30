"use client";

import { deferBrowserRead } from "@/lib/deferBrowserRead";
import { useState, useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { toast } from "sonner";
import { trackAlertCreated } from "@/lib/analytics";
import { UpgradeModal } from "@/components/UpgradeModal";

interface Props {
  from: string;
  to: string;
  cabin: string;
  currentPrice: number;
  lang: "fr" | "en";
  formatPrice?: (usd: number) => string;
}

const L = {
  fr: {
    title: "Alerte prix",
    desc: "Recevez un email quand le prix baisse de 10%+",
    email: "Votre email",
    btn: "Créer l'alerte",
    sending: "Création…",
    pending: "Vérifiez votre boîte mail pour activer l’alerte",
    success: "Alerte créée ! Vous recevrez un email quand le prix baisse.",
    duplicate: "Alerte déjà active pour cette route.",
    maxed: "Limite d'alertes atteinte.",
    error: "Erreur, réessayez.",
    route: "Route",
    target: "Alerte si prix <",
  },
  en: {
    title: "Price alert",
    desc: "Get notified when price drops 10%+",
    email: "Your email",
    btn: "Create alert",
    sending: "Creating…",
    pending: "Check your inbox to activate your alert",
    success: "Alert created! We'll email you when the price drops.",
    duplicate: "Alert already active for this route.",
    maxed: "Maximum alerts reached.",
    error: "Error, please retry.",
    route: "Route",
    target: "Alert if price <",
  },
};

type AlertIconName = "bell" | "gift" | "lock" | "spark";

function AlertIcon({ name, className = "h-4 w-4" }: { name: AlertIconName; className?: string }) {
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

  if (name === "bell") {
    return (
      <svg {...common}>
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9" />
        <path d="M10 21h4" />
      </svg>
    );
  }
  if (name === "gift") {
    return (
      <svg {...common}>
        <path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7" />
        <path d="M2 7h20v5H2z" />
        <path d="M12 22V7" />
        <path d="M12 7H7.5a2.5 2.5 0 1 1 2.2-3.7L12 7Z" />
        <path d="M12 7h4.5a2.5 2.5 0 1 0-2.2-3.7L12 7Z" />
      </svg>
    );
  }
  if (name === "lock") {
    return (
      <svg {...common}>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" />
      <path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z" />
    </svg>
  );
}

export function PriceAlertForm({ from, to, cabin, currentPrice, lang, formatPrice }: Props) {
  const t = L[lang];
  const fmt = formatPrice ?? ((usd: number) => `$${Math.round(usd)}`);
  const alertsHref = lang === "fr" ? "/alertes" : "/en/alertes";
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "pending" | "success" | "error" | "duplicate" | "maxed" | "limitReached">("idle");
  const [frequency, setFrequency] = useState<"instant" | "daily" | "weekly">("instant");
  const [createdAlertId, setCreatedAlertId] = useState<string | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [pushState, setPushState] = useState<"idle" | "loading" | "granted" | "denied" | "unsupported">("idle");

  useEffect(() => deferBrowserRead(() => {
    try {
      const saved = localStorage.getItem("keza:alertes:email");
      if (saved) setEmail(saved);
    } catch { /* localStorage unavailable */ }
  }), []);

  const defaultTarget = Math.round(currentPrice * 0.9);
  const [customTarget, setCustomTarget] = useState(defaultTarget);
  const targetPrice = customTarget > 0 && customTarget < currentPrice ? customTarget : defaultTarget;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || status === "loading") return;

    setStatus("loading");
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email, from, to, cabin, currentPrice, lang,
          targetPrice,
          ref: sessionStorage.getItem("keza_ref") ?? undefined,
          notifFrequency: frequency,
        }),
      });

      if (res.status === 202) {
        setStatus("pending");
      } else if (res.status === 201) {
        setStatus("success");
        toast.success(t.success);
        trackAlertCreated({ from, to, cabin, currentPrice });
        try {
          const data = await res.clone().json();
          if (data?.alert?.id) setCreatedAlertId(data.alert.id);
        } catch { /* ignore — push button just won't render */ }
        // Remember email so /alertes can pre-fill it
        try {
          localStorage.setItem("keza:alertes:email", email.trim().toLowerCase());
        } catch { /* localStorage unavailable (SSR/private browsing) */ }
      } else if (res.status === 409) {
        setStatus("duplicate");
        toast.warning(t.duplicate);
      } else if (res.status === 429) {
        const data = await res.json().catch(() => ({}));
        if (data.code === "FREE_LIMIT_REACHED") {
          setStatus("limitReached");
          setShowUpgradeModal(true);
          toast.warning(t.maxed);
        } else {
          setStatus("maxed");
          toast.warning(t.maxed);
        }
      } else {
        setStatus("error");
        toast.error(t.error);
      }
    } catch (err) {
      Sentry.captureException(err);
      setStatus("error");
      toast.error(t.error);
    }
  }

  async function handleEnablePush() {
    if (typeof window === "undefined") return;
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushState("unsupported");
      return;
    }
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      console.warn("[PriceAlertForm] NEXT_PUBLIC_VAPID_PUBLIC_KEY is not set");
      setPushState("unsupported");
      return;
    }

    setPushState("loading");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushState("denied");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey).buffer as ArrayBuffer,
      });
      const json = sub.toJSON() as { keys?: { p256dh?: string; auth?: string } };

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: {
            endpoint: sub.endpoint,
            keys: {
              p256dh: json.keys?.p256dh ?? "",
              auth: json.keys?.auth ?? "",
            },
          },
          email,
          alertId: createdAlertId,
        }),
      });

      if (res.ok || res.status === 201) {
        try { localStorage.setItem("keza:push:status:" + email.toLowerCase(), "1"); } catch { /* ignore */ }
        setPushState("granted");
        toast.success(lang === "fr" ? "Notifications activées" : "Notifications enabled");
      } else {
        setPushState("idle");
        toast.error(lang === "fr" ? "Impossible d'activer les notifications" : "Could not enable notifications");
      }
    } catch (err) {
      console.error("[PriceAlertForm] push subscribe failed:", err);
      setPushState("idle");
    }
  }

  if (status === "pending") {
    return <p role="status" className="rounded-2xl border border-primary/20 bg-surface p-4 text-sm font-medium text-fg">{t.pending}</p>;
  }

  if (status === "success") {
    const canShowPush =
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission !== "granted" &&
      pushState !== "granted";

    return (
      <div className="bg-success/10 border border-success/30 rounded-2xl p-4 flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-success/25 bg-success/10 text-success">
          <AlertIcon name="bell" className="h-4 w-4" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-bold text-success">{t.success}</p>
          <p className="text-xs text-muted mt-1">
            {from} → {to} · {t.target} {fmt(targetPrice)}
          </p>
          {pushState === "granted" && (
            <p className="mt-3 text-xs text-success">
              ✓ {lang === "fr" ? "Notifications push activées" : "Push notifications enabled"}
            </p>
          )}
          {pushState === "denied" && (
            <p className="mt-3 text-xs text-muted">
              {lang === "fr"
                ? "Permission refusée — activez-la dans les réglages du navigateur"
                : "Permission denied — enable it in your browser settings"}
            </p>
          )}
          {canShowPush && pushState !== "denied" && (
            <button
              type="button"
              onClick={handleEnablePush}
              disabled={pushState === "loading"}
              className="mt-3 w-full text-xs text-muted border border-border rounded-xl py-2 px-4 hover:border-primary/50 transition-colors disabled:opacity-50"
            >
              <span className="inline-flex items-center justify-center gap-1.5">
                <AlertIcon name="bell" className="h-3.5 w-3.5" />
                {pushState === "loading"
                ? lang === "fr" ? "Activation…" : "Enabling…"
                : lang === "fr" ? "Activer les notifications push" : "Enable push notifications"}
              </span>
            </button>
          )}
          <p className="text-xs text-muted mt-3 flex flex-wrap items-center gap-1.5">
            <AlertIcon name="gift" className="h-3.5 w-3.5 text-primary" />
            {lang === "fr"
              ? "Invitez un ami et gagnez une alerte bonus →"
              : "Invite a friend and earn a bonus alert →"}{" "}
            <Link href={alertsHref} className="text-primary hover:underline">
              {lang === "fr" ? "Mon espace alertes" : "My alerts"}
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
    <form
      onSubmit={handleSubmit}
      className="bg-gradient-to-br from-primary/5 to-blue-500/5 border border-primary/20 rounded-2xl p-4 space-y-3"
    >
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-primary">
          <AlertIcon name="bell" className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-bold text-fg">{t.title}</p>
          <p className="text-[11px] text-muted">{t.desc}</p>
        </div>
      </div>

      {/* Route + target price (editable) */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="bg-surface-2 px-2 py-1 rounded-lg font-mono font-bold text-xs text-muted">
          {from} → {to}
        </span>
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <span>{t.target}</span>
          <span className="text-muted/60">$</span>
          <input
            aria-label={lang === "fr" ? "Prix cible en dollars" : "Target price in dollars"}
            type="number"
            min={1}
            max={Math.round(currentPrice * 0.99)}
            value={customTarget}
            onChange={e => {
              const v = Math.round(Number(e.target.value));
              if (v > 0 && v < currentPrice) setCustomTarget(v);
            }}
            className="w-20 bg-surface-2 border border-border rounded-lg px-2 py-0.5 text-xs text-fg focus:outline-none focus:border-primary/50 text-center"
          />
          <span className="text-muted/50 text-[10px]">
            ({Math.round((1 - customTarget / currentPrice) * 100)}% {lang === "fr" ? "de réduction" : "off"})
          </span>
        </div>
      </div>

      {/* Frequency */}
      <div>
        <label className="block text-xs text-muted mb-1.5">
          {lang === "fr" ? "Fréquence de notification" : "Notification frequency"}
        </label>
        <div className="grid grid-cols-3 gap-2">
          {(["instant", "daily", "weekly"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFrequency(f)}
              className={`py-2 rounded-xl text-xs font-medium border transition-colors ${
                frequency === f
                  ? "bg-accent border-accent text-white"
                  : "bg-surface border-border text-muted hover:border-accent/50"
              }`}
            >
              {f === "instant"
                ? lang === "fr" ? "Instantané" : "Instant"
                : f === "daily"
                ? lang === "fr" ? "Quotidien" : "Daily"
                : lang === "fr" ? "Hebdo" : "Weekly"}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted mt-1">
          {frequency === "instant"
            ? lang === "fr" ? "Dès qu'un prix bas est détecté" : "As soon as a low price is detected"
            : frequency === "daily"
            ? lang === "fr" ? "Un récap quotidien si prix bas" : "Daily recap when prices are low"
            : lang === "fr" ? "Un récap chaque lundi" : "A recap every Monday"}
        </p>
      </div>

      {/* Email input + submit */}
      <div className="flex gap-2">
        <input
          aria-label="E-mail"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t.email}
          className="flex-1 bg-surface border border-border rounded-xl px-3 py-2.5 text-sm text-fg placeholder:text-subtle focus:outline-none focus:border-primary/50 transition-colors"
        />
        <button
          type="submit"
          disabled={status === "loading"}
          className="bg-primary hover:bg-primary/90 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-all disabled:opacity-50 whitespace-nowrap"
        >
          {status === "loading" ? t.sending : t.btn}
        </button>
      </div>

      {/* Error states */}
      {status === "duplicate" && (
        <p className="text-xs text-warning">{t.duplicate}</p>
      )}
      {status === "maxed" && (
        <p className="text-xs text-warning">{t.maxed}</p>
      )}
      {status === "error" && (
        <p className="text-xs text-red-400">{t.error}</p>
      )}
      {status === "limitReached" && (
        <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-400">
            <AlertIcon name="lock" className="h-4 w-4" />
            {lang === "fr" ? "Limite de l’offre gratuite atteinte" : "Free plan alert limit reached"}
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowUpgradeModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 transition-colors"
            >
              <AlertIcon name="spark" className="h-3.5 w-3.5" />
              {lang === "fr" ? "Passer en Pro — alertes illimitées →" : "Upgrade to Pro — unlimited alerts →"}
            </button>
            <Link href={alertsHref} className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/80 transition-colors">
              <AlertIcon name="gift" className="h-3.5 w-3.5" />
              {lang === "fr" ? "Parrainer un ami (+1 alerte gratuite) →" : "Refer a friend (+1 free alert) →"}
            </Link>
          </div>
        </div>
      )}
    </form>

    {/* Upgrade modal — shown when free limit is hit */}
    {showUpgradeModal && (
      <UpgradeModal
        lang={lang}
        onClose={() => setShowUpgradeModal(false)}
        prefillEmail={email}
      />
    )}
    </>
  );
}

// ─── Utility ──────────────────────────────────────────────────────────────────

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from(Array.from(rawData, (c) => c.charCodeAt(0)));
}
