import "server-only";

import { randomUUID } from "node:crypto";
import { strictRedisDeleteIfValue, strictRedisGet, strictRedisSet, strictRedisSetIfValue } from "@/lib/redis";

const CLAIM_TTL_SECONDS = 31 * 24 * 60 * 60;

export type EmailClaimResult =
  | { status: "claimed"; token: string }
  | { status: "sent" }
  | { status: "unresolved" };

// Upstash deserialises a stored "1" (the marker written before this module) to the number 1.
export function isSentMarker(value: unknown): boolean {
  return value === "sent" || value === "1" || value === 1;
}

export async function claimCronEmail(key: string): Promise<EmailClaimResult> {
  const token = randomUUID();
  const claimed = await strictRedisSet(key, `pending:${token}`, { nx: true, ex: CLAIM_TTL_SECONDS });
  if (claimed === "OK") return { status: "claimed", token };

  const state = await strictRedisGet<unknown>(key);
  return { status: isSentMarker(state) ? "sent" : "unresolved" };
}

export async function confirmCronEmail(key: string, token: string): Promise<void> {
  const confirmed = await strictRedisSetIfValue(key, `pending:${token}`, "sent", CLAIM_TTL_SECONDS);
  if (!confirmed) throw new Error("Email delivery claim could not be confirmed");
}

export async function releaseRejectedCronEmail(key: string, token: string): Promise<void> {
  if (!await strictRedisDeleteIfValue(key, `pending:${token}`)) {
    throw new Error("Rejected email claim could not be released");
  }
}
