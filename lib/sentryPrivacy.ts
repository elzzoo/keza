const SENSITIVE_FIELDS = /^(?:email|user_email|keza_email|authorization|cookie|set-cookie|token)$/i;
const SENSITIVE_QUERY_VALUE = /((?:^|[?&#]|%3f|%26|%23)(?:email|token)(?:=|%3d))(?:(?!%26|%23)[^&#\s])*/gi;
const JSON_TOKEN = /("token"\s*:\s*")[^"]*(")/gi;
const EMAIL_ADDRESS = /[a-z0-9.!#$%&'*+/=?^`{|}~-]+(?:@|%40|%2540)[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;

function redact(value: unknown, seen: WeakMap<object, unknown>): unknown {
  if (typeof value === "string") {
    return value
      .replace(SENSITIVE_QUERY_VALUE, "$1[Filtered]")
      .replace(JSON_TOKEN, "$1[Filtered]$2")
      .replace(EMAIL_ADDRESS, "[Filtered]");
  }
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);

  if (Array.isArray(value)) {
    const result: unknown[] = [];
    seen.set(value, result);
    for (const item of value) result.push(redact(item, seen));
    return result;
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  const result: Record<string, unknown> = {};
  seen.set(value, result);
  for (const [key, item] of Object.entries(value)) {
    const safeKey = key.replace(EMAIL_ADDRESS, "[Filtered]");
    result[safeKey] = SENSITIVE_FIELDS.test(key) ? "[Filtered]" : redact(item, seen);
  }
  return result;
}

export function redactSentryEmail<T>(event: T): T {
  return redact(event, new WeakMap()) as T;
}
