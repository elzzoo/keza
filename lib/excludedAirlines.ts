// lib/excludedAirlines.ts
// Airlines the user never wants to see again. Device-local, never sent to a server.
import type { KeyValueStore } from "@/lib/awardSeenStore";
import type { FlightResult } from "@/lib/engine/types";
import { iataToAirline } from "@/lib/iataAirlines";

const KEY = "keza_excluded_airlines";
const MAX = 30;

export function readExcluded(store: KeyValueStore | null): string[] {
  if (!store) return [];
  try {
    const v = JSON.parse(store.getItem(KEY) ?? "[]");
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((x): x is string => typeof x === "string" && x.trim().length >= 2 && x.length <= 40).map((x) => x.trim()))].slice(0, MAX);
  } catch {
    return [];
  }
}

function save(store: KeyValueStore | null, list: string[]): string[] {
  try {
    store?.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return list;
}

export function addExcluded(store: KeyValueStore | null, code: string): string[] {
  if (!store) return [];
  const trimmed = code.trim();
  const c = trimmed.length === 2 ? trimmed.toUpperCase() : trimmed;
  const cur = readExcluded(store);
  if (c.length < 2 || c.length > 40 || cur.some((x) => x.toLowerCase() === c.toLowerCase())) return cur;
  return save(store, [...cur, c].slice(-MAX));
}

export function removeExcluded(store: KeyValueStore | null, code: string): string[] {
  return save(store, readExcluded(store).filter((x) => x.toLowerCase() !== code.trim().toLowerCase()));
}

function tokens(value: string): string[] {
  const v = value.trim().toLowerCase();
  const name = value.trim().length === 2 ? iataToAirline(value.trim().toUpperCase()) : null;
  return name ? [v, name.toLowerCase()] : [v];
}

/** A flight is hidden if ANY of its airlines (names or IATA codes) is excluded. */
export function filterExcluded(results: FlightResult[], excluded: string[]): FlightResult[] {
  if (excluded.length === 0) return results;
  const bad = new Set(excluded.flatMap(tokens));
  return results.filter(
    (r) => ![...(r.airlines ?? []), ...(r.returnAirlines ?? [])].some((a) => tokens(a).some((t) => bad.has(t))),
  );
}
