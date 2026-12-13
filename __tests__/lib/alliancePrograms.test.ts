import { listAlliancePrograms, programCanBook } from "@/lib/alliancePrograms";
import type { FlightResult } from "@/lib/engine/types";

const o = (program: string, type: string, total: number, via?: string) => ({ program, type, totalMilesCost: total, via }) as never;
const mk = (over: Partial<FlightResult>) =>
  ({ cashCost: 900, airlines: ["Air France"], source: "DUFFEL", milesOptions: [], ...over }) as unknown as FlightResult;

describe("listAlliancePrograms", () => {
  it("returns null without a sourced flight or miles options", () => {
    expect(listAlliancePrograms([])).toBeNull();
    expect(listAlliancePrograms([mk({ source: "SYNTHETIC" })])).toBeNull();
    expect(listAlliancePrograms([mk({})])).toBeNull();
  });
  it("keeps one row per program (cheapest) sorted, with the carrier alliance", () => {
    const v = listAlliancePrograms([mk({ milesOptions: [o("Flying Blue", "DIRECT", 700), o("Flying Blue", "TRANSFER", 650, "Amex"), o("Delta SkyMiles", "ALLIANCE", 800)] })])!;
    expect(v.alliances).toEqual(["SkyTeam"]);
    expect(v.rows.map((r) => [r.program, r.totalUsd])).toEqual([["Flying Blue", 650], ["Delta SkyMiles", 800]]);
  });
  it("shows nothing when a carrier is unknown or alliances are mixed", () => {
    const opts = [o("X", "DIRECT", 500)];
    expect(listAlliancePrograms([mk({ airlines: ["Mystery Air"], milesOptions: opts })])).toBeNull();
    expect(listAlliancePrograms([mk({ airlines: ["Air France", "Lufthansa"], milesOptions: opts })])).toBeNull();
  });
  it("counts return carriers: AF out and LH back shows nothing", () => {
    expect(listAlliancePrograms([mk({ returnAirlines: ["Lufthansa"], milesOptions: [o("X", "DIRECT", 500)] })])).toBeNull();
    expect(listAlliancePrograms([mk({ returnAirlines: ["KLM"], milesOptions: [o("X", "DIRECT", 500)] })])).not.toBeNull();
  });
  it("drops expired promos and marks purchases", () => {
    const expired = { ...(o("Flying Blue", "TRANSFER", 100, "Amex") as object), promoValidUntil: "2020-01-01" } as never;
    const v = listAlliancePrograms([mk({ milesOptions: [expired, o("Flying Blue", "TRANSFER", 700, "Achat Flying Blue")] })])!;
    expect(v.rows).toHaveLength(1);
    expect(v.rows[0].purchase).toBe(true);
  });
});

it.each([
  ["British Airways", "Air Senegal"],
  ["Air Senegal", "British Airways"],
])("rejects an incompatible segment even alongside an independent carrier (%s, %s)", (first, second) => {
  expect(programCanBook("Flying Blue", [first, second])).toBe(false);
  expect(programCanBook("Flying Blue", ["Air France", "Air Senegal"])).toBe(true);
});
