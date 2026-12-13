import "server-only";

import {
  redisKeyPrefix,
  strictRedisGet,
  strictRedisKeys,
  strictRedisLrange,
  strictRedisSmembers,
  strictRedisZrange,
} from "@/lib/redis";

import { getStrictIdsFromIndex } from "@/lib/priceAlertIndexes";

export const REDIS_BACKUP_LAST_KEY = "keza:backup:redis:last";
export const REDIS_BACKUP_COUNTS_KEY = "keza:backup:redis:last_counts";
export const REDIS_BACKUP_META_KEY = "keza:backup:redis:last_meta";
export const REDIS_BACKUP_STATE_TTL_SECONDS = 30 * 24 * 60 * 60;

const ALERTS_ROUTES_KEY = "keza:alerts:routes";
const B2B_LEADS_KEY = "keza:b2b:leads";
const PUSH_SUBS_KEY = "keza:push:subscriptions";
const PRO_WAITLIST_KEY = "keza:pro:waitlist";
const NEWSLETTER_KEY = "keza:newsletter:subscribers";

export interface CriticalRedisBackup {
  exportedAt: string;
  formatVersion: 2;
  redis: {
    keyPrefix: string | null;
    nodeEnv: string | null;
    vercelEnv: string | null;
  };
  sources: {
    priceAlerts: Awaited<ReturnType<typeof exportPriceAlerts>>;
    b2bLeads: unknown[];
    pushSubscriptions: Awaited<ReturnType<typeof exportPushSubscriptions>>;
    proWaitlist: unknown[];
    newsletterSubscribers: unknown[];
    milesAlerts: Awaited<ReturnType<typeof exportMilesAlerts>>;
  };
  counts: {
    priceAlerts: number;
    missingPriceAlerts: number;
    b2bLeads: number;
    pushGlobalSubscriptions: number;
    pushEmailBuckets: number;
    proWaitlist: number;
    newsletterSubscribers: number;
    milesAlerts: number;
  };
}

export interface RedisBackupMeta {
  exportedAt: string;
  emailed: boolean;
  warning?: string;
  emailTo?: string;
}

function routeAlertIndexKey(route: string): string {
  const [from, to] = route.split(":");
  return `keza:alerts:route:${from}:${to}`;
}

function alertKey(id: string): string {
  return `keza:alert:${id}`;
}

export function parseJsonMember<T>(value: unknown): T | unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as T;
  } catch {
    return value;
  }
}

async function exportPriceAlerts() {
  const routes = await getStrictIdsFromIndex(ALERTS_ROUTES_KEY);
  const routeIndexes = await Promise.all(
    routes.map(async (route) => ({
      route,
      alertIds: await getStrictIdsFromIndex(routeAlertIndexKey(route)),
    })),
  );

  const alertIds = Array.from(new Set(routeIndexes.flatMap((route) => route.alertIds)));
  const alerts = await Promise.all(
    alertIds.map(async (id) => ({
      id,
      value: await strictRedisGet(alertKey(id)),
    })),
  );

  return {
    routes,
    routeIndexes,
    alerts: alerts.filter((entry) => entry.value !== null),
    missingAlertIds: alerts.filter((entry) => entry.value === null).map((entry) => entry.id),
  };
}

async function exportPushSubscriptions() {
  const [globalRaw, perEmailKeys] = await Promise.all([
    strictRedisSmembers(PUSH_SUBS_KEY),
    strictRedisKeys("keza:push:subs:*"),
  ]);

  const perEmail = await Promise.all(
    perEmailKeys.map(async (key) => ({
      key,
      subscriptions: (await strictRedisSmembers(key)).map((item) => parseJsonMember(item)),
    })),
  );

  return {
    global: globalRaw.map((item) => parseJsonMember(item)),
    perEmail,
  };
}

async function exportMilesAlerts() {
  const keys = await strictRedisKeys("keza:miles-alert:*");
  const alerts = await Promise.all(
    keys.map(async (key) => ({
      key,
      value: await strictRedisGet(key),
    })),
  );
  return alerts.filter((entry) => entry.value !== null);
}

export async function buildCriticalRedisBackup(now = new Date()): Promise<CriticalRedisBackup> {
  const [priceAlerts, b2bLeadsRaw, pushSubscriptions, proWaitlist, newsletterSubscribers, milesAlerts] =
    await Promise.all([
      exportPriceAlerts(),
      strictRedisLrange(B2B_LEADS_KEY, 0, 499),
      exportPushSubscriptions(),
      strictRedisZrange(PRO_WAITLIST_KEY, 0, -1),
      strictRedisZrange(NEWSLETTER_KEY, 0, -1),
      exportMilesAlerts(),
    ]);

  return {
    exportedAt: now.toISOString(),
    formatVersion: 2,
    redis: {
      keyPrefix: redisKeyPrefix() || null,
      nodeEnv: process.env.NODE_ENV ?? null,
      vercelEnv: process.env.VERCEL_ENV ?? null,
    },
    sources: {
      priceAlerts,
      b2bLeads: b2bLeadsRaw.map((item) => parseJsonMember(item)),
      pushSubscriptions,
      proWaitlist,
      newsletterSubscribers,
      milesAlerts,
    },
    counts: {
      priceAlerts: priceAlerts.alerts.length,
      missingPriceAlerts: priceAlerts.missingAlertIds.length,
      b2bLeads: b2bLeadsRaw.length,
      pushGlobalSubscriptions: pushSubscriptions.global.length,
      pushEmailBuckets: pushSubscriptions.perEmail.length,
      proWaitlist: proWaitlist.length,
      newsletterSubscribers: newsletterSubscribers.length,
      milesAlerts: milesAlerts.length,
    },
  };
}
