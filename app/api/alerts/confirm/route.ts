import { NextRequest, NextResponse } from "next/server";
import { activatePriceAlert, invalidPriceAlertConfirmation } from "@/lib/activatePriceAlert";
import { readPriceAlertConfirmation } from "@/lib/priceAlertConfirmation";
import { logError } from "@/lib/logger";
import { rateLimitResponse } from "@/lib/ratelimit";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  try {
    const limited = await rateLimitResponse(req, {
      namespace: "api:alerts:confirm",
      limit: 30,
      windowSeconds: 60,
      strict: true,
    });
    if (limited) return limited;

    const pending = await readPriceAlertConfirmation(body?.token);
    if (!pending) return invalidPriceAlertConfirmation();

    return await activatePriceAlert(pending.request, { ref: pending.ref, pendingKey: pending.key });
  } catch (err) {
    logError("[api/alerts/confirm] POST", err);
    return NextResponse.json({ error: "Price alert confirmation is temporarily unavailable." }, { status: 503 });
  }
}
