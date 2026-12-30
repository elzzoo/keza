"use client";

import { useState } from "react";
import { CabinType } from "@/lib/seatAlerts";

export interface SeatAlertFormProps {
  lang?: "fr" | "en";
  onSuccess?: () => void;
  onError?: (error: string) => void;
}

const CABINS: { value: CabinType; fr: string; en: string }[] = [
  { value: "ECONOMY", fr: "Économie", en: "Economy" },
  { value: "PREMIUM_ECONOMY", fr: "Économie premium", en: "Premium Economy" },
  { value: "BUSINESS", fr: "Affaires", en: "Business Class" },
  { value: "FIRST", fr: "Première", en: "First Class" },
];

export function SeatAlertForm({ lang = "en", onSuccess, onError }: SeatAlertFormProps) {
  const fr = lang === "fr";
  const [route, setRoute] = useState("");
  const [cabin, setCabin] = useState<CabinType>("BUSINESS");
  const [minPrice, setMinPrice] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch("/api/alerts/seat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          route: route.toUpperCase(),
          cabin,
          minPrice: parseInt(minPrice, 10),
        }),
      });

      if (!res.ok) throw new Error(fr ? "Impossible d’enregistrer votre alerte" : "Failed to save alert");

      setRoute("");
      setMinPrice("");
      onSuccess?.();
    } catch (err) {
      onError?.(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4 bg-white rounded-lg border">
      <h3 className="font-bold text-lg">{fr ? "Créez une alerte de tarif estimé par cabine" : "Create a fare estimate alert by cabin"}</h3>

      <div>
        <label className="block text-sm font-medium mb-1">{fr ? "Trajet (ex. SIN-LAX)" : "Route (e.g., SIN-LAX)"}</label>
        <input
          type="text"
          value={route}
          onChange={(e) => setRoute(e.target.value)}
          placeholder="SIN-LAX"
          required
          className="w-full px-3 py-2 border rounded"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">{fr ? "Cabine" : "Cabin Class"}</label>
        <select
          value={cabin}
          onChange={(e) => setCabin(e.target.value as CabinType)}
          className="w-full px-3 py-2 border rounded"
        >
          {CABINS.map((c) => (
            <option key={c.value} value={c.value}>
              {c[lang]}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">{fr ? "Tarif estimé maximal (USD)" : "Max estimated fare (USD)"}</label>
        <input
          aria-label={fr ? "Tarif estimé maximal en dollars" : "Max estimated fare in dollars"}
          type="number"
          value={minPrice}
          onChange={(e) => setMinPrice(e.target.value)}
          placeholder="5000"
          required
          className="w-full px-3 py-2 border rounded"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-blue-600 text-white py-2 rounded font-medium hover:bg-blue-700 disabled:opacity-50"
      >
        {fr ? (loading ? "Création…" : "Créer l’alerte") : (loading ? "Creating..." : "Create Alert")}
      </button>
    </form>
  );
}
