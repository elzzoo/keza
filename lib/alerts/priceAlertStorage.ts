import "server-only";
import { randomUUID } from "crypto";
import { prefixRedisKey, redis, strictRedisEval, strictRedisGet, strictRedisSet } from "../redis";
import { getStrictIdsFromIndex } from "../priceAlertIndexes";
import { CREATE_PRICE_ALERT_SCRIPT } from "../priceAlertCreateScript";
import { logError } from "@/lib/logger";
import { isValidCabin } from "@/lib/validate";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface PriceAlert {
  id: string;
  email: string;
  from: string;
  to: string;
  cabin: "economy" | "premium" | "business" | "first";
  /** Price when alert was created */
  basePrice: number;
  /** Threshold: notify when price drops below this (default: basePrice * 0.9) */
  targetPrice: number;
  createdAt: string;
  /** Last time we checked this alert */
  lastCheckedAt?: string;
  /** Last price we found */
  lastPrice?: number;
  /** Number of notifications sent */
  notifCount: number;
  active: boolean;
  /** How often to notify. "instant" = as soon as price drops (max 1/24h). "daily" = daily digest. "weekly" = weekly digest. */
  notifFrequency: "instant" | "daily" | "weekly";
  /**
   * Optional miles-value alert. When set, the cron also checks whether the
   * given program's CPP (cents per point / per mile) on this corridor is ≥
   * targetCpp. Fires independently of the cash price trigger.
   */
  milesAlert?: {
    program: string;    // e.g. "Singapore KrisFlyer"
    targetCpp: number;  // e.g. 1.5 (meaning ≥1.5¢ per mile/point)
    baseCpp: number;    // CPP at time of alert creation (context)
  };
}

// ─── Redis keys ─────────────────────────────────────────────────────────────

const ALERTS_BY_EMAIL = (email: string) => `keza:alerts:email:${email.toLowerCase()}`;
const ALERTS_BY_ROUTE = (from: string, to: string) => `keza:alerts:route:${from}:${to}`;
const ALERT_KEY = (id: string) => `keza:alert:${id}`;
const ALL_ROUTES_KEY = "keza:alerts:routes"; // Set of "FROM:TO" active routes

// ─── ID generation ──────────────────────────────────────────────────────────

function generateId(): string {
  return `alt_${randomUUID().replace(/-/g, '')}`;
}

// ─── Index helpers (atomic SET ops) ─────────────────────────────────────────

const INDEX_TTL = 90 * 86400;
// Older indexes are stored as JSON arrays. Preserve their format when
// reading them, so this path never overwrites a concurrent creation.
async function getIdsFromIndex(key: string): Promise<string[]> {
  const members = await redis.smembers<string[]>(key);
  if (members.length > 0) return members;
  const legacy = await redis.get<unknown>(key);
  return Array.isArray(legacy) ? legacy.filter((id): id is string => typeof id === "string") : [];
}

async function removeFromIndex(key: string, id: string): Promise<void> {
  await redis.srem(key, id);
}

async function syncAlertRecord(alert: PriceAlert, strict = false): Promise<void> {
  if (process.env.PRICE_ALERTS_POSTGRES_SYNC !== "1") return;
  try {
    const { syncPriceAlertToPostgres } = await import("@/lib/alertsPostgres");
    await syncPriceAlertToPostgres(alert);
  } catch (err: unknown) {
    logError("[alerts] postgres sync failed", err);
    if (strict) throw err;
  }
}

async function readFromPostgresOrRedis<T>(
  readFromPostgres: () => Promise<T>,
  readFromRedis: () => Promise<T>,
  context: string
): Promise<T> {
  if (process.env.PRICE_ALERTS_POSTGRES_SYNC !== "1") {
    return readFromRedis();
  }
  try {
    return await readFromPostgres();
  } catch (err: unknown) {
    logError(`[alerts] postgres read failed (${context}), falling back to Redis`, err);
    return readFromRedis();
  }
}

// ─── Create alert ───────────────────────────────────────────────────────────

export interface CreatePriceAlertParams {
  email: string;
  from: string;
  to: string;
  cabin: string;
  currentPrice: number;
  targetPrice?: number;  // Optional custom target — defaults to currentPrice × 0.9
  notifFrequency?: "instant" | "daily" | "weekly";
  milesAlert?: { program: string; targetCpp: number; baseCpp: number };
}

type CreatePriceAlertResult =
  | { status: "created"; alert: PriceAlert; first: boolean }
  | { status: "unavailable" }
  | { status: "limit"; current: number }
  | { status: "duplicate"; existingId: string };

export async function createAlert(params: CreatePriceAlertParams): Promise<PriceAlert> {
  const result = await persistPriceAlert(params, null, false);
  if (result.status !== "created") throw new Error("Unexpected alert creation result");
  return result.alert;
}

export async function createAlertWithinQuota(
  params: CreatePriceAlertParams,
  limit: number | null,
  pendingKey?: string,
): Promise<CreatePriceAlertResult> {
  return persistPriceAlert(params, limit, true, pendingKey);
}

async function persistPriceAlert(
  params: CreatePriceAlertParams,
  limit: number | null,
  enforceUniqueness: boolean,
  pendingKey?: string,
): Promise<CreatePriceAlertResult> {
  const id = generateId();
  // Use provided targetPrice if valid (> 0 and < currentPrice), else 90% default.
  const computedTarget = params.targetPrice && params.targetPrice > 0 && params.targetPrice < params.currentPrice
    ? Math.round(params.targetPrice)
    : Math.round(params.currentPrice * 0.9);

  // Validate cabin before casting
  const validCabin = isValidCabin(params.cabin) ? params.cabin : "economy";

  const alert: PriceAlert = {
    id,
    email: params.email.toLowerCase().trim(),
    from: params.from.toUpperCase(),
    to: params.to.toUpperCase(),
    cabin: validCabin as PriceAlert["cabin"],
    basePrice: params.currentPrice,
    targetPrice: computedTarget,
    createdAt: new Date().toISOString(),
    notifCount: 0,
    active: true,
    notifFrequency: params.notifFrequency ?? "instant",
    ...(params.milesAlert ? { milesAlert: params.milesAlert } : {}),
  };

  // The mirror can still hold active records after their Redis TTL expires.
  // Redis merges these with its current records, including concurrent writes
  // that have yet to reach the mirror, before making the atomic decision.
  const mirrored = process.env.PRICE_ALERTS_POSTGRES_SYNC === "1" && enforceUniqueness
    ? await (await import("@/lib/alertsPostgres")).getActivePriceAlertsByEmailFromPostgres(alert.email)
    : [];
  const route = `${alert.from}:${alert.to}`;
  const [status, detail] = await strictRedisEval<[string, number | string | undefined]>(
    CREATE_PRICE_ALERT_SCRIPT,
    [
      ALERT_KEY(id), ALERTS_BY_EMAIL(alert.email), ALERTS_BY_ROUTE(alert.from, alert.to), ALL_ROUTES_KEY,
      ...(pendingKey ? [pendingKey] : []),
    ],
    [
      JSON.stringify(alert),
      prefixRedisKey(ALERT_KEY("")),
      INDEX_TTL,
      route,
      limit ?? -1,
      enforceUniqueness ? 1 : 0,
      JSON.stringify(mirrored.map(({ id, from, to, cabin }) => ({ id, from, to, cabin, active: true }))),
    ],
  );
  if (status === "unavailable") return { status };
  if (status === "limit" && typeof detail === "number") return { status, current: detail };
  if (status === "duplicate" && typeof detail === "string") return { status, existingId: detail };
  if (status !== "created" || typeof detail !== "number") throw new Error("Redis did not confirm alert creation");

  await syncAlertRecord(alert);
  return { status, alert, first: detail === 0 };
}

// ─── Get alerts ─────────────────────────────────────────────────────────────

export async function getAlertsByEmail(email: string): Promise<PriceAlert[]> {
  return readFromPostgresOrRedis(
    async () => {
      const { getActivePriceAlertsByEmailFromPostgres } = await import("@/lib/alertsPostgres");
      return getActivePriceAlertsByEmailFromPostgres(email);
    },
    () => getAlertsByEmailFromRedis(email),
    "getAlertsByEmail"
  );
}

async function getAlertsByEmailFromRedis(email: string): Promise<PriceAlert[]> {
  const ids = await getIdsFromIndex(ALERTS_BY_EMAIL(email.toLowerCase()));
  const alerts: PriceAlert[] = [];
  for (const id of ids) {
    const alert = await redis.get<PriceAlert>(ALERT_KEY(id));
    if (alert && alert.active) alerts.push(alert);
  }
  return alerts;
}

export async function getAlertById(id: string): Promise<PriceAlert | null> {
  return readFromPostgresOrRedis(
    async () => {
      const { getPriceAlertByIdFromPostgres } = await import("@/lib/alertsPostgres");
      return getPriceAlertByIdFromPostgres(id);
    },
    () => redis.get<PriceAlert>(ALERT_KEY(id)),
    "getAlertById"
  );
}

export async function getAlertsByRoute(
  from: string,
  to: string,
  options?: { strictRedisFallback?: boolean }
): Promise<PriceAlert[]> {
  return readFromPostgresOrRedis(
    async () => {
      const { getActivePriceAlertsByRouteFromPostgres } = await import("@/lib/alertsPostgres");
      return getActivePriceAlertsByRouteFromPostgres(from, to);
    },
    () => getAlertsByRouteFromRedis(from, to, options?.strictRedisFallback),
    "getAlertsByRoute"
  );
}

async function getAlertsByRouteFromRedis(from: string, to: string, strict = false): Promise<PriceAlert[]> {
  const ids = strict
    ? await getStrictIdsFromIndex(ALERTS_BY_ROUTE(from, to))
    : await getIdsFromIndex(ALERTS_BY_ROUTE(from, to));
  if (ids.length === 0) return [];

  // Fetch alerts for this route (N+1 is mitigated by digest cron parallelization)
  const alerts: PriceAlert[] = [];
  for (const id of ids) {
    const alert = strict
      ? await strictRedisGet<PriceAlert>(ALERT_KEY(id))
      : await redis.get<PriceAlert>(ALERT_KEY(id));
    if (alert && alert.active) alerts.push(alert);
  }
  return alerts;
}

export async function getAllActiveRoutes(options?: { strictRedisFallback?: boolean }): Promise<string[]> {
  return readFromPostgresOrRedis(
    async () => {
      const { getAllActivePriceAlertRoutesFromPostgres } = await import("@/lib/alertsPostgres");
      return getAllActivePriceAlertRoutesFromPostgres();
    },
    async () => {
      const routes = options?.strictRedisFallback
        ? await getStrictIdsFromIndex(ALL_ROUTES_KEY)
        : await redis.smembers(ALL_ROUTES_KEY);
      return routes;
    },
    "getAllActiveRoutes"
  );
}

// ─── Update alert frequency ─────────────────────────────────────────────────

export async function updateAlertFrequency(
  id: string,
  frequency: "instant" | "daily" | "weekly"
): Promise<boolean> {
  const alert = await redis.get<PriceAlert>(ALERT_KEY(id));
  if (!alert) return false;
  alert.notifFrequency = frequency;
  await redis.set(ALERT_KEY(id), alert, { ex: INDEX_TTL });
  await syncAlertRecord(alert);
  return true;
}

// ─── Get all active alerts grouped by email ─────────────────────────────────

export async function getAllActiveAlertsByEmail(): Promise<Map<string, PriceAlert[]>> {
  return readFromPostgresOrRedis(
    async () => {
      const { getAllActivePriceAlertsByEmailFromPostgres } = await import("@/lib/alertsPostgres");
      return getAllActivePriceAlertsByEmailFromPostgres();
    },
    getAllActiveAlertsByEmailFromRedis,
    "getAllActiveAlertsByEmail"
  );
}

async function getAllActiveAlertsByEmailFromRedis(): Promise<Map<string, PriceAlert[]>> {
  const routes = await redis.smembers(ALL_ROUTES_KEY);
  const byEmail = new Map<string, PriceAlert[]>();

  for (const routeKey of routes) {
    const [from, to] = (routeKey as string).split(":");
    if (!from || !to) continue;
    const ids = await getIdsFromIndex(ALERTS_BY_ROUTE(from, to));
    if (ids.length === 0) continue;

    // Fetch alerts for this route (parallelized by caller with Promise.all)
    for (const id of ids) {
      const alert = await redis.get<PriceAlert>(ALERT_KEY(id));
      if (!alert || !alert.active) continue;
      const existing = byEmail.get(alert.email) ?? [];
      existing.push(alert);
      byEmail.set(alert.email, existing);
    }
  }

  return byEmail;
}

// ─── Deactivate alert ───────────────────────────────────────────────────────

export async function deactivateAlert(id: string): Promise<boolean> {
  const alert = await redis.get<PriceAlert>(ALERT_KEY(id));
  if (!alert) return false;
  alert.active = false;
  await redis.set(ALERT_KEY(id), alert, { ex: 7 * 86400 });

  // Remove from email and route indexes atomically
  await removeFromIndex(ALERTS_BY_EMAIL(alert.email), id);
  await removeFromIndex(ALERTS_BY_ROUTE(alert.from, alert.to), id);

  // Remove route from active-routes Set if no active alerts remain on it
  await strictRedisEval(
    `if redis.call('EXISTS', KEYS[1]) == 0 then
      return redis.call('SREM', KEYS[2], ARGV[1])
    end
    return 0`,
    [ALERTS_BY_ROUTE(alert.from, alert.to), ALL_ROUTES_KEY],
    [`${alert.from}:${alert.to}`],
  ).catch((err) => logError("[alerts] route index cleanup failed", err));
  await syncAlertRecord(alert);

  return true;
}

// ─── Update alert after check ───────────────────────────────────────────────

export async function updateAlertAfterCheck(
  id: string,
  lastPrice: number,
  notified: boolean,
  options?: { requireConfirmedWrite?: boolean },
): Promise<void> {
  const strict = options?.requireConfirmedWrite === true;
  const alert = strict
    ? await strictRedisGet<PriceAlert>(ALERT_KEY(id))
    : await redis.get<PriceAlert>(ALERT_KEY(id));
  if (!alert) {
    if (strict) throw new Error(`Alert unavailable after delivery: ${id}`);
    return;
  }
  alert.lastCheckedAt = new Date().toISOString();
  alert.lastPrice = lastPrice;
  if (notified) alert.notifCount++;
  if (strict) {
    if (await strictRedisSet(ALERT_KEY(id), alert, { ex: 90 * 86400 }) !== "OK") {
      throw new Error(`Alert update not confirmed: ${id}`);
    }
  } else {
    await redis.set(ALERT_KEY(id), alert, { ex: 90 * 86400 });
  }
  await syncAlertRecord(alert, strict);
}
