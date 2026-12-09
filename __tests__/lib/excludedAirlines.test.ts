import { addExcluded, filterExcluded, readExcluded, removeExcluded } from "@/lib/excludedAirlines";
import type { KeyValueStore } from "@/lib/awardSeenStore";
import type { FlightResult } from "@/lib/engine/types";

const mem = (): KeyValueStore => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const f = (airlines: string[], returnAirlines?: string[]) => ({ airlines, returnAirlines }) as unknown as FlightResult;

describe("excludedAirlines", () => {
  it("adds, dedupes, normalises and removes codes", () => {
    const s = mem();
    addExcluded(s, "tk");
    addExcluded(s, "TK");
    addExcluded(s, "x");
    addExcluded(s, "ET");
    expect(readExcluded(s)).toEqual(["TK", "ET"]);
    expect(removeExcluded(s, "tk")).toEqual(["ET"]);
  });
  it("ignores corrupt storage and missing store", () => {
    const s = mem();
    s.setItem("keza_excluded_airlines", "{oops");
    expect(readExcluded(s)).toEqual([]);
    expect(readExcluded(null)).toEqual([]);
    expect(addExcluded(null, "TK")).toEqual([]);
  });
  it("hides flights using an excluded airline on either leg", () => {
    const list = [f(["AF"]), f(["TK"]), f(["AF"], ["ET"])];
    expect(filterExcluded(list, ["TK", "ET"])).toHaveLength(1);
    expect(filterExcluded(list, [])).toBe(list);
  });
});
