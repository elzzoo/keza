"use client";

import { useEffect, useState } from "react";
import { nearestFares } from "@/lib/nearbyFares";
import type { CalendarDay } from "@/lib/engine/types";

interface Leg { from: string; to: string; date: string }

interface Props {
  legs: Leg[];
  lang: "fr" | "en";
  formatPrice?: (usd: number) => string;
  onPick: (leg: Leg) => void;
}

/** Shown after an empty search: nearby days that do have a recent one-way fare. */
export function NearbyFares({ legs, lang, formatPrice, onPick }: Props) {
  const [found, setFound] = useState<{ key: string; rows: { leg: Leg; days: CalendarDay[] }[] } | null>(null);
  const key = legs.map((l) => `${l.from}-${l.to}-${l.date}`).join("|");

  useEffect(() => {
    const controller = new AbortController();
    const today = new Date().toISOString().slice(0, 10);
    Promise.all(
      key.split("|").map(async (id) => {
        const leg = { from: id.slice(0, 3), to: id.slice(4, 7), date: id.slice(8) };
        const res = await fetch(`/api/calendar?from=${leg.from}&to=${leg.to}&month=${leg.date.slice(0, 7)}`, {
          signal: controller.signal,
        });
        const json = res.ok ? ((await res.json()) as { days?: CalendarDay[] }) : {};
        return { leg, days: nearestFares(json.days ?? [], leg.date, today) };
      }),
    )
      .then((rows) => setFound({ key, rows: rows.filter((r) => r.days.length > 0) }))
      .catch(() => {});
    return () => controller.abort();
  }, [key]);

  if (found?.key !== key || found.rows.length === 0) return null;
  const fr = lang === "fr";
  const locale = fr ? "fr-FR" : "en-US";

  return (
    <section className="mt-3 rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold text-fg">
        {fr ? "Dates voisines avec un tarif récent" : "Nearby dates with a recent fare"}
      </h2>
      <p className="mt-1 text-xs text-muted">
        {fr
          ? "Aller simple en classe éco, par personne. Le prix peut avoir changé."
          : "One-way economy fare, per person. The price may have changed."}
      </p>
      {found.rows.map(({ leg, days }) => (
        <div key={`${leg.from}-${leg.to}`} className="mt-3">
          <p className="text-xs font-semibold text-muted">{leg.from} → {leg.to}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {days.map((day) => (
              <button
                key={day.date}
                type="button"
                onClick={() => onPick({ from: leg.from, to: leg.to, date: day.date })}
                className="min-h-11 rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-left text-xs hover:border-primary/40"
              >
                <span className="block text-muted">
                  {new Date(`${day.date}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short" })}
                </span>
                <span className="block font-bold text-fg">{formatPrice ? formatPrice(day.price) : `$${day.price}`}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
