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
  it("matches airline names and codes interchangeably", () => {
    const s = mem();
    expect(addExcluded(s, "Air France")).toEqual(["Air France"]);
    expect(filterExcluded([f(["Air France"]), f(["Thai Airways"])], ["Air France"])).toHaveLength(1);
    expect(filterExcluded([f(["AF"]), f(["TG"])], ["Air France"])).toHaveLength(1);
    expect(filterExcluded([f(["Air France"]), f(["TG"])], ["AF"])).toHaveLength(1);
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
