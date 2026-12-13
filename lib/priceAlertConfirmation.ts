import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { sendPriceAlertVerificationEmail, type CreatePriceAlertParams } from "@/lib/alerts";
import { logError } from "@/lib/logger";
import { strictRedisDeleteIfValue, strictRedisEval, strictRedisGet } from "@/lib/redis";

const TOKEN_TTL = 24 * 60 * 60;
const EMAIL_WINDOW = 60 * 60;
const EMAIL_LIMIT = 3;

const RESERVE_CONFIRMATION = `
-- The caller supplies the clock: some Redis services refuse TIME before a write.
local millis = tonumber(ARGV[6])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', millis - tonumber(ARGV[4]) * 1000)
-- A transport retry of the same reservation must never claim a second slot.
if redis.call('ZSCORE', KEYS[1], ARGV[2]) then
  if redis.call('GET', KEYS[2]) == ARGV[1] then return 1 end
  return 0
end
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[5]) then return 0 end
redis.call('ZADD', KEYS[1], millis, ARGV[2])
redis.call('EXPIRE', KEYS[1], ARGV[4])
if not redis.call('SET', KEYS[2], ARGV[1], 'NX', 'EX', ARGV[3]) then
  return redis.error_reply('Cannot stage alert confirmation')
end
return 1
`;

const MARK_CONFIRMATION_READY = `
local current = redis.call('GET', KEYS[1])
if current == ARGV[2] then return 1 end
if current ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
return 1
`;

interface PendingPriceAlert {
  request: CreatePriceAlertParams;
  ref?: string;
  ready: boolean;
}

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const pendingKey = (tokenHash: string) => `keza:alerts:pending:${tokenHash}`;

export async function requestPriceAlertConfirmation(
  request: CreatePriceAlertParams,
  lang: "fr" | "en",
  ref?: string,
): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hash(token);
  const key = pendingKey(tokenHash);
  const rateKey = `keza:alerts:confirmation-rate:${hash(request.email)}`;
  const pending = { request, ref, ready: false } satisfies PendingPriceAlert;
  const staged = JSON.stringify(pending);
  const reserved = await strictRedisEval<number>(
    RESERVE_CONFIRMATION,
    [rateKey, key],
    [staged, tokenHash, TOKEN_TTL, EMAIL_WINDOW, EMAIL_LIMIT, Date.now()],
  );
  if (reserved === 0) return;
  if (reserved !== 1) throw new Error("Redis did not confirm the email reservation");

  try {
    await sendPriceAlertVerificationEmail(request, lang, token, tokenHash);
  } catch {
    // A transport failure can still result in delivery. Keep the rate slot
    // and discard the staged value, which is never eligible for confirmation.
    await strictRedisDeleteIfValue(key, staged).catch(() => {
      logError("[alerts] Could not clean up staged confirmation");
    });
    throw new Error("Could not send price alert verification email");
  }

  const ready = JSON.stringify({ ...pending, ready: true });
  const updated = await strictRedisEval<number>(MARK_CONFIRMATION_READY, [key], [staged, ready]);
  if (updated !== 1) throw new Error("Redis did not enable alert confirmation");
}

export async function readPriceAlertConfirmation(token: unknown) {
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return null;

  const key = pendingKey(hash(token));
  const pending = await strictRedisGet<PendingPriceAlert>(key);
  if (pending?.ready !== true) return null;

  return { key, request: pending.request, ref: pending.ref };
}
