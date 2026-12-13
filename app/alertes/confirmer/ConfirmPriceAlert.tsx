"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Button } from "@/components/ui";

const COPY = {
  fr: {
    title: "Confirmez votre alerte prix",
    button: "Activer l’alerte",
    active: "Votre alerte est active.",
    invalid: "Ce lien a expiré ou a déjà été utilisé.",
    duplicate: "Une alerte est déjà active pour ce trajet et cette cabine.",
    quota: "Vous avez atteint votre quota d’alertes actives.",
    retry: "La confirmation est temporairement indisponible. Veuillez réessayer.",
    manage: "Gérer mes alertes",
  },
  en: {
    title: "Confirm your price alert",
    button: "Activate alert",
    active: "Your alert is active.",
    invalid: "This link has expired or has already been used.",
    duplicate: "An alert for this route and cabin is already active.",
    quota: "You have reached your active alert limit.",
    retry: "Confirmation is temporarily unavailable. Please try again.",
    manage: "Manage my alerts",
  },
};

type Outcome = "active" | "invalid" | "duplicate" | "quota" | "retry";

function createConfirmationFragment() {
  let token: string | null | undefined;

  return {
    subscribe(onChange: () => void) {
      if (token === undefined) {
        const fragment = new URLSearchParams(window.location.hash.slice(1));
        const value = fragment.get("token");
        if (fragment.has("token")) {
          window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
        }
        token = value && /^[a-f0-9]{64}$/.test(value) ? value : null;
        onChange();
      }
      return () => {};
    },
    getToken: () => token,
    clear: () => { token = null; },
  };
}

export function ConfirmPriceAlert({ lang }: { lang: "fr" | "en" }) {
  const [fragment] = useState(createConfirmationFragment);
  const fragmentToken = useSyncExternalStore(fragment.subscribe, fragment.getToken, () => undefined);
  const [consumed, setConsumed] = useState(false);
  const token = consumed ? null : fragmentToken;
  const [loading, setLoading] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>();
  const submitting = useRef(false);
  const copy = COPY[lang];

  async function confirm() {
    if (!token || submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setOutcome(undefined);
    let result: Outcome = "retry";
    try {
      const response = await fetch("/api/alerts/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (response.status === 201) result = "active";
      else if (response.status === 410) result = "invalid";
      else if (response.status === 409) result = "duplicate";
      else if (response.status === 429) {
        const body = await response.json();
        if (body?.code === "FREE_LIMIT_REACHED") result = "quota";
      }
    } catch {
      // Keep the token in memory so a transient error can be retried.
    } finally {
      if (result !== "retry") {
        fragment.clear();
        setConsumed(true);
      }
      setOutcome(result);
      setLoading(false);
      submitting.current = false;
    }
  }

  const message = outcome ? copy[outcome] : token === null ? copy.invalid : null;

  return (
    <main className="mx-auto max-w-lg space-y-5 px-4 py-16 text-fg" lang={lang}>
      <h1 className="text-2xl font-black">{copy.title}</h1>
      {message && <p role="status" className="text-sm">{message}</p>}
      {token && (
        <Button type="button" onClick={confirm} loading={loading} disabled={loading}>
          {copy.button}
        </Button>
      )}
      {token === null && (
        <Link href={lang === "en" ? "/en/alertes" : "/alertes"} className="inline-block text-sm text-primary hover:underline">
          {copy.manage}
        </Link>
      )}
    </main>
  );
}
