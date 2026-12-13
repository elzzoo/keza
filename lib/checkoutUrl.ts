// Lemon Squeezy issues checkout URLs on its hosted store domains.
export function isAllowedCheckoutUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && !url.password &&
      /^[a-z0-9-]+\.lemonsqueezy\.com$/.test(url.hostname);
  } catch {
    return false;
  }
}
