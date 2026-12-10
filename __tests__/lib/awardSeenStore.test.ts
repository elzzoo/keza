import { clearSighting, readSighting, sightingKey, writeSighting, type KeyValueStore } from "@/lib/awardSeenStore";

const mem = (): KeyValueStore => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

describe("awardSeenStore", () => {
  const ctx = { date: "2027-01-08", cabin: "economy", tripType: "roundtrip", passengers: 2 };
  const key = sightingKey("cdg", "bkk", "Avios", ctx);
  it("scopes a sighting to the exact trip", () => {
    expect(sightingKey("CDG", "BKK", "Avios", { ...ctx, date: "2027-02-01" })).not.toBe(key);
    expect(sightingKey("CDG", "BKK", "Avios", { ...ctx, cabin: "business" })).not.toBe(key);
    expect(sightingKey("CDG", "BKK", "Avios", { ...ctx, tripType: "oneway" })).not.toBe(key);
    expect(sightingKey("CDG", "BKK", "Avios", { ...ctx, passengers: 1 })).not.toBe(key);
  });
  it("round-trips a sighting", () => {
    const s = mem();
    const w = writeSighting(s, key, 2, new Date("2026-12-09T10:00:00Z"));
    expect(readSighting(s, key)).toEqual(w);
  });
  it("rejects invalid seat counts and corrupt data", () => {
    const s = mem();
    expect(writeSighting(s, key, 0)).toBeNull();
    expect(writeSighting(s, key, 10)).toBeNull();
    s.setItem(key, "{bad");
    expect(readSighting(s, key)).toBeNull();
    s.setItem(key, JSON.stringify({ seenAt: "nope", seats: 2 }));
    expect(readSighting(s, key)).toBeNull();
  });
  it("clears and tolerates a missing store", () => {
    const s = mem();
    writeSighting(s, key, 1);
    clearSighting(s, key);
    expect(readSighting(s, key)).toBeNull();
    expect(readSighting(null, key)).toBeNull();
    expect(writeSighting(null, key, 1)).toBeNull();
  });
});

describe("tripDateKey", () => {
  it("includes the return date only for round trips", async () => {
    const { tripDateKey } = await import("@/lib/awardSeenStore");
    expect(tripDateKey("2027-01-08", "roundtrip", "2027-01-15")).toBe("2027-01-08/2027-01-15");
    expect(tripDateKey("2027-01-08", "oneway", "2027-01-15")).toBe("2027-01-08");
    expect(tripDateKey("2027-01-08", "roundtrip")).toBe("2027-01-08");
  });
});
