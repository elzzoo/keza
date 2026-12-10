// lib/alliancePrograms.ts
// For the cheapest sourced flight: every loyalty program that can book it with miles,
// grouped by how (own program / alliance partner / bank transfer). All figures are
// estimates from the reference data; nothing here confirms an award seat.
import type { FlightResult } from "@/lib/engine/types";
import { ALLIANCES } from "@/lib/alliances";

export interface AllianceProgramRow {
  program: string;
  how: "DIRECT" | "ALLIANCE" | "TRANSFER";
  totalUsd: number;
  via?: string;
}

export interface AllianceView {
  alliances: string[]; // alliances of the operating carriers (unknown carriers are skipped)
  unknownCarriers: string[]; // carriers with no alliance in the reference data
  rows: AllianceProgramRow[]; // cheapest first, one row per program
}

export function listAlliancePrograms(results: FlightResult[], max = 8): AllianceView | null {
  const sourced = results.filter((r) => r.source !== undefined && r.source !== "SYNTHETIC" && !r.isSupplemental && r.cashCost > 0);
  if (sourced.length === 0) return null;
  const flight = sourced.reduce((a, b) => (b.cashCost < a.cashCost ? b : a));
  const names = flight.airlines ?? [];
  const alliances = [...new Set(names.map((n) => ALLIANCES[n]).filter((x): x is string => !!x))];
  const unknownCarriers = names.filter((n) => !ALLIANCES[n]);
  const best = new Map<string, AllianceProgramRow>();
  for (const o of flight.milesOptions ?? []) {
    if (!(o.totalMilesCost > 0)) continue;
    const cur = best.get(o.program);
    if (!cur || o.totalMilesCost < cur.totalUsd) {
      best.set(o.program, { program: o.program, how: o.type as AllianceProgramRow["how"], totalUsd: o.totalMilesCost, via: o.via });
    }
  }
  const rows = [...best.values()].sort((a, b) => a.totalUsd - b.totalUsd).slice(0, max);
  return rows.length ? { alliances, unknownCarriers, rows } : null;
}
