// lib/awardSeenStore.ts
// Remembers, on the user's device only, that THEY saw an award seat.
// KEZA never fetches award availability itself; this is user-attested evidence.

import { hasCompleteSegments, type FlightResult, type FlightSegment } from "./engine/types";

export interface SeatSighting {
  seenAt: string; // ISO timestamp
  seats: number;
}

export interface KeyValueStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const PREFIX = "keza_award_seen:";

/** Departure date, plus the return date for round trips: a sighting covers both legs. */
export function tripDateKey(date: string, tripType?: string, returnDate?: string): string {
  return tripType === "roundtrip" && returnDate ? `${date}/${returnDate}` : date;
}

/** Keys include every flight segment and exclude old route-only sightings. */
export function itinerarySightingKey(flight: FlightResult, program: string): string | null {
  const { outboundSegments, returnSegments, tripType, cabin, passengers } = flight;
  if (flight.isSupplemental || flight.source === "SYNTHETIC" || !hasCompleteSegments(outboundSegments)) return null;
  if (tripType === "roundtrip" && !hasCompleteSegments(returnSegments)) return null;
  const legKey = (leg: FlightSegment[]) => leg.map(({ flightNumber, from, to, departure }) => [flightNumber, from, to, departure]);
  const outbound = legKey(outboundSegments);
  const inbound = tripType === "roundtrip" && returnSegments ? legKey(returnSegments) : null;
  return `${PREFIX}v2:${JSON.stringify([program, cabin, passengers, tripType, outbound, inbound])}`;
}

export function readSighting(store: KeyValueStore | null, key: string): SeatSighting | null {
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<SeatSighting>;
    if (typeof v.seenAt !== "string" || !Number.isFinite(Date.parse(v.seenAt))) return null;
    if (typeof v.seats !== "number" || !Number.isInteger(v.seats) || v.seats < 1 || v.seats > 9) return null;
    return { seenAt: v.seenAt, seats: v.seats };
  } catch {
    return null;
  }
}

export function writeSighting(store: KeyValueStore | null, key: string, seats: number, now = new Date()): SeatSighting | null {
  if (!store || !Number.isInteger(seats) || seats < 1 || seats > 9) return null;
  const s: SeatSighting = { seenAt: now.toISOString(), seats };
  try {
    store.setItem(key, JSON.stringify(s));
    return s;
  } catch {
    return null;
  }
}

export function clearSighting(store: KeyValueStore | null, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}
