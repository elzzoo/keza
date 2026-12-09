// lib/excludedAirlines.ts
// Airlines the user never wants to see again. Device-local, never sent to a server.
import type { KeyValueStore } from "@/lib/awardSeenStore";
import type { FlightResult } from "@/lib/engine/types";

const KEY = "keza_excluded_airlines";
const MAX = 30;

export function readExcluded(store: KeyValueStore | null): string[] {
  if (!store) return [];
  try {
    const v = JSON.parse(store.getItem(KEY) ?? "[]");
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((x): x is string => typeof x === "string" && /^[A-Z0-9]{2}$/.test(x)))].slice(0, MAX);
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
  const c = code.trim().toUpperCase();
  const cur = readExcluded(store);
  if (!/^[A-Z0-9]{2}$/.test(c) || cur.includes(c)) return cur;
  return save(store, [...cur, c].slice(-MAX));
}

export function removeExcluded(store: KeyValueStore | null, code: string): string[] {
  return save(store, readExcluded(store).filter((x) => x !== code.toUpperCase()));
}

/** A flight is hidden if ANY of its marketing/operating airlines is excluded. */
export function filterExcluded(results: FlightResult[], excluded: string[]): FlightResult[] {
  if (excluded.length === 0) return results;
  const bad = new Set(excluded);
  return results.filter((r) => ![...(r.airlines ?? []), ...(r.returnAirlines ?? [])].some((a) => bad.has(a)));
}
