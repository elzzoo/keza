import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";
import { safeCompare } from "@/lib/auth";
import * as Sentry from "@sentry/nextjs";

type AlertTokenAction = "manage" | "unsubscribe";

interface AlertTokenPayload {
  sub: string;
  action: AlertTokenAction;
  exp: number;
  v?: number;
}

const MANAGE_TTL_SECONDS = 7 * 24 * 60 * 60;
const UNSUBSCRIBE_TTL_SECONDS = 180 * 24 * 60 * 60;
const SEALED_MANAGE_PREFIX = "v3.";

function getTokenSecret(): string | undefined {
  // ALERT_TOKEN_SECRET is required. Never fall back to ADMIN_SECRET or CRON_SECRET —
  // those are separate secrets; cross-use would allow forgery of alert tokens.
  if (!process.env.ALERT_TOKEN_SECRET && process.env.NODE_ENV === "production") {
    Sentry.captureMessage("[alertTokens] ALERT_TOKEN_SECRET is not set. Alert token signing will fail.", "error");
  }
  return process.env.ALERT_TOKEN_SECRET;
}

function base64UrlJson(payload: AlertTokenPayload): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function sign(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

function createToken(payload: AlertTokenPayload): string | null {
  const secret = getTokenSecret();
  if (!secret) return null;

  const encodedPayload = base64UrlJson(payload);
  return `${encodedPayload}.${sign(encodedPayload, secret)}`;
}

function readToken(token: string | null | undefined): AlertTokenPayload | null {
  const secret = getTokenSecret();
  if (!secret || !token) return null;

  const [encodedPayload, signature, trailing] = token.split(".");
  if (!encodedPayload || !signature || trailing !== undefined) return null;

  const expected = sign(encodedPayload, secret);
  if (!safeCompare(signature, expected)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as AlertTokenPayload;
    if (!payload.sub || !payload.action || !Number.isInteger(payload.exp)) return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function manageEncryptionKey(secret: string): Buffer {
  return createHmac("sha256", secret).update("keza:alert-manage:v3").digest();
}

export function createManageAlertsToken(email: string): string | null {
  const secret = getTokenSecret();
  if (!secret) return null;

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", manageEncryptionKey(secret), iv);
  const payload = {
    sub: email.trim().toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + MANAGE_TTL_SECONDS,
  };
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return SEALED_MANAGE_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

export function getManageAlertsEmail(token: string | null | undefined): string | null {
  if (!token) return null;
  if (!token.startsWith(SEALED_MANAGE_PREFIX)) {
    const legacy = readToken(token);
    return legacy?.action === "manage" && legacy.v === 2 ? legacy.sub : null;
  }

  const secret = getTokenSecret();
  if (!secret) return null;
  const encoded = token.slice(SEALED_MANAGE_PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  try {
    const sealed = Buffer.from(encoded, "base64url");
    if (sealed.toString("base64url") !== encoded) return null;
    const decipher = createDecipheriv("aes-256-gcm", manageEncryptionKey(secret), sealed.subarray(0, 12));
    decipher.setAuthTag(sealed.subarray(12, 28));
    const { sub, exp } = JSON.parse(Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]).toString("utf8"));
    return typeof sub === "string" && sub && Number.isInteger(exp) && exp > Math.floor(Date.now() / 1000) ? sub : null;
  } catch {
    return null;
  }
}

export function verifyManageAlertsToken(email: string, token: string | null | undefined): boolean {
  return getManageAlertsEmail(token) === email.trim().toLowerCase();
}

export function createUnsubscribeAlertToken(alertId: string): string | null {
  return createToken({
    sub: alertId,
    action: "unsubscribe",
    exp: Math.floor(Date.now() / 1000) + UNSUBSCRIBE_TTL_SECONDS,
  });
}

export function verifyUnsubscribeAlertToken(alertId: string, token: string | null | undefined): boolean {
  const payload = readToken(token);
  return payload?.action === "unsubscribe" && safeCompare(payload.sub, alertId);
}
