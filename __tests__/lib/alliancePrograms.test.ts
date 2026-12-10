import { listAlliancePrograms } from "@/lib/alliancePrograms";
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
  it("flags carriers missing from the alliance data instead of guessing", () => {
    const v = listAlliancePrograms([mk({ airlines: ["Mystery Air"], milesOptions: [o("X", "DIRECT", 500)] })])!;
    expect(v.alliances).toEqual([]);
    expect(v.unknownCarriers).toEqual(["Mystery Air"]);
  });
});
