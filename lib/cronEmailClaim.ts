import "server-only";

import { strictRedisGet, strictRedisSet } from "@/lib/redis";

const CLAIM_TTL_SECONDS = 31 * 24 * 60 * 60;

export type EmailClaimResult = "claimed" | "sent" | "unresolved";

export async function claimCronEmail(key: string): Promise<EmailClaimResult> {
  const claimed = await strictRedisSet(key, "pending", { nx: true, ex: CLAIM_TTL_SECONDS });
  if (claimed === "OK") return "claimed";

  const state = await strictRedisGet<string>(key);
  return state === "1" ? "sent" : "unresolved";
}

export async function confirmCronEmail(key: string): Promise<void> {
  const confirmed = await strictRedisSet(key, "1", { xx: true, ex: CLAIM_TTL_SECONDS });
  if (confirmed !== "OK") throw new Error("Email delivery claim could not be confirmed");
}
