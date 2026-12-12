// lib/alliancePrograms.ts
// For the cheapest sourced flight: every loyalty program that can book it with miles,
// grouped by how (own program / alliance partner / bank transfer). All figures are
// estimates from the reference data; nothing here confirms an award seat.
import type { FlightResult } from "@/lib/engine/types";
import { ALLIANCES, allianceOf } from "@/lib/alliances";
import { PROGRAM_TO_AIRLINE } from "@/lib/programEngine";
import { iataToAirline } from "@/lib/iataAirlines";
import { PROGRAMS_BY_NAME } from "@/lib/globalPrograms";
import { AWARD_PARTNERS } from "@/data/awardPartners";

/**
 * Can this program book a flight operated by these carriers? Only says no when it is sure:
 * unknown program or any unknown carrier means "cannot judge" and the option is kept.
 */
export function programCanBook(program: string, carriers: string[]): boolean {
  const own = PROGRAM_TO_AIRLINE[program] ?? PROGRAMS_BY_NAME[program]?.airline;
  // Unknown carriers cannot be judged, but they do not excuse a known incompatible one.
  const known = carriers.filter((c) => c === own || allianceOf(c));
  if (!own || known.length === 0) return true;
  const alliance = ALLIANCES[own];
  const partners = AWARD_PARTNERS[program]?.airlines ?? [];
  const isOwn = (c: string) => c === own || iataToAirline(c) === own || c.replace(/ (Airways|Airlines)$/, "") === own;
  const isPartner = (c: string) => partners.includes(c) || partners.includes(iataToAirline(c) ?? "");
  // Other independent carriers have partners we do not model; the program's own airline is not one.
  if (known.some((c) => !isOwn(c) && allianceOf(c) === "Independent")) return true;
  if (!alliance || alliance === "Independent") return (partners.length === 0 && known.some(isOwn)) || known.every((c) => isOwn(c) || isPartner(c));
  // Every carrier of the trip (both ways, every connection) must be the program's airline,
  // in its alliance or a listed partner: one incompatible leg means no single award ticket.
  return known.every((c) => isOwn(c) || allianceOf(c) === alliance || isPartner(c));
}

export interface AllianceProgramRow {
  program: string;
  how: "DIRECT" | "ALLIANCE" | "TRANSFER";
  totalUsd: number;
  via?: string;
  purchase: boolean;
}

export interface AllianceView {
  alliances: string[]; // alliances of the operating carriers (unknown carriers are skipped)
  unknownCarriers: string[]; // carriers with no alliance in the reference data
  rows: AllianceProgramRow[]; // cheapest first, one row per program
}

export function listAlliancePrograms(results: FlightResult[], now: Date = new Date(), max = 8): AllianceView | null {
  const sourced = results.filter((r) => r.source !== undefined && r.source !== "SYNTHETIC" && !r.isSupplemental && r.cashCost > 0);
  if (sourced.length === 0) return null;
  const flight = sourced.reduce((a, b) => (b.cashCost < a.cashCost ? b : a));
  // Round trips: the return carriers count too, otherwise an AF out / LH back trip looks single-alliance.
  const names = [...new Set([...(flight.airlines ?? []), ...(flight.returnAirlines ?? [])])];
    // Several carriers can mix alliances (and only the outbound carriers may be listed): we do not
  // claim a program can book the whole trip unless every carrier is known and in one alliance.
  const alliances = [...new Set(names.map((n) => allianceOf(n)).filter((x): x is string => !!x))];
  const unknownCarriers = names.filter((n) => !allianceOf(n));
  const best = new Map<string, AllianceProgramRow>();
  for (const o of flight.milesOptions ?? []) {
    if (!(o.totalMilesCost > 0)) continue;
    if (o.promoValidUntil && Date.parse(`${o.promoValidUntil.slice(0, 10)}T23:59:59.999Z`) < now.getTime()) continue;
    const cur = best.get(o.program);
    if (!cur || o.totalMilesCost < cur.totalUsd) {
      best.set(o.program, { program: o.program, how: o.type as AllianceProgramRow["how"], totalUsd: o.totalMilesCost, via: o.via, purchase: o.type === "TRANSFER" && !!o.via?.startsWith("Achat") });
    }
  }
  const rows = [...best.values()].sort((a, b) => a.totalUsd - b.totalUsd).slice(0, max);
  if (unknownCarriers.length > 0 || alliances.length !== 1) return null;
  return rows.length ? { alliances, unknownCarriers, rows } : null;
}
