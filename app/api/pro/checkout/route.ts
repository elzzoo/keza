import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAllowedCheckoutUrl } from "@/lib/checkoutUrl";
import * as Sentry from "@sentry/nextjs";
import { createCheckoutUrl } from "@/lib/lemonsqueezy";
import { rateLimitResponse } from "@/lib/ratelimit";
import { isValidEmail } from "@/lib/validate";
import { logError } from "@/lib/logger";

// POST /api/pro/checkout — create a Lemon Squeezy checkout session
export async function POST(req: NextRequest) {
  return Sentry.withMonitor("checkout-api", async () => {
    const limited = await rateLimitResponse(req, {
      namespace: "api:pro:checkout",
      limit: 10,
      windowSeconds: 60 * 60,
    });
    if (limited) return limited;

    try {
      const session = await getServerSession(authOptions);
      const email = session?.user?.email;
      if (!isValidEmail(email)) {
        return NextResponse.json({ error: "Authentication required" }, { status: 401 });
      }

      // Only the language is read from the caller; the address comes from the session.
      const body = (await req.json().catch(() => null)) as { lang?: unknown } | null;
      const url = await createCheckoutUrl(email.trim().toLowerCase(), body?.lang === "en" ? "en" : "fr");
      if (!isAllowedCheckoutUrl(url)) {
        return NextResponse.json({ error: "Invalid payment URL" }, { status: 502 });
      }
      return NextResponse.json({ url });
    } catch (err) {
      logError("[api/pro/checkout] Failed to create checkout", err);
      Sentry.captureException(err, {
        tags: { route: "checkout" },
      });
      // If env vars not set, return 503 with clear message
      const message = err instanceof Error ? err.message : "Unknown error";
      if (message.includes("not configured")) {
        return NextResponse.json(
          { error: "Payments not yet configured" },
          { status: 503 }
        );
      }
      // Generic error message to prevent information disclosure
      return NextResponse.json(
        { error: "Internal server error" },
        { status: 500 }
      );
    }
  });
}
