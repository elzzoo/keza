import { NextRequest, NextResponse } from "next/server";
import {
  getAlertById,
  getAlertsByEmail,
  updateAlertFrequency,
  type CreatePriceAlertParams,
} from "@/lib/alerts";
import { getManageAlertsEmail, verifyManageAlertsToken } from "@/lib/alertTokens";
import { rateLimitResponse } from "@/lib/ratelimit";
import { isValidEmail, isValidIata, isValidCabin, isValidPrice } from "@/lib/validate";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { activatePriceAlert } from "@/lib/activatePriceAlert";
import { requestPriceAlertConfirmation } from "@/lib/priceAlertConfirmation";
import { logError } from "@/lib/logger";

// POST /api/alerts — request a price alert
export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimitResponse(req, {
      namespace: "api:alerts:post",
      limit: 5,
      windowSeconds: 60 * 60,
      strict: true,
    });
    if (limited) return limited;

    let body;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { email, from, to, cabin, currentPrice, targetPrice, ref, notifFrequency, milesAlert, lang } = body ?? {};
    const freq = (["instant", "daily", "weekly"] as const).includes(notifFrequency) ? notifFrequency as "instant" | "daily" | "weekly" : "instant";

    // Validate optional milesAlert payload
    const validatedMilesAlert = (
      milesAlert &&
      typeof milesAlert.program === "string" &&
      milesAlert.program.length > 0 &&
      typeof milesAlert.targetCpp === "number" &&
      milesAlert.targetCpp > 0 &&
      milesAlert.targetCpp <= 20 &&
      typeof milesAlert.baseCpp === "number"
    )
      ? { program: milesAlert.program as string, targetCpp: milesAlert.targetCpp as number, baseCpp: milesAlert.baseCpp as number }
      : undefined;

    if (!email || !from || !to || !currentPrice) {
      return NextResponse.json(
        { error: "Missing required fields: email, from, to, currentPrice" },
        { status: 400 }
      );
    }

    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!isValidEmail(normalizedEmail) || normalizedEmail.indexOf("@") !== normalizedEmail.lastIndexOf("@")) {
      return NextResponse.json({ error: "Invalid email" }, { status: 400 });
    }
    if (!isValidIata(from) || !isValidIata(to)) {
      return NextResponse.json({ error: "from and to must be valid 3-letter IATA codes" }, { status: 400 });
    }
    if (cabin && !isValidCabin(cabin)) {
      return NextResponse.json({ error: "cabin must be economy, premium, business, or first" }, { status: 400 });
    }
    if (!isValidPrice(currentPrice)) {
      return NextResponse.json({ error: "currentPrice must be a positive number up to 50000" }, { status: 400 });
    }

    // Optional custom target price — validated: must be > 0, < currentPrice, finite, and no more than 2 decimals
    const validatedTargetPrice = (
      typeof targetPrice === "number" &&
      Number.isFinite(targetPrice) &&
      targetPrice > 0 &&
      targetPrice < Number(currentPrice) &&
      targetPrice <= 50_000 &&
      Math.round(targetPrice * 100) / 100 === targetPrice // Validate at most 2 decimal places (cents)
    ) ? Math.round(targetPrice * 100) / 100 : undefined;

    const request: CreatePriceAlertParams = {
      email: normalizedEmail,
      from: from.toUpperCase(),
      to: to.toUpperCase(),
      cabin: cabin || "economy",
      currentPrice: Number(currentPrice),
      targetPrice: validatedTargetPrice,
      notifFrequency: freq,
      ...(validatedMilesAlert ? { milesAlert: validatedMilesAlert } : {}),
    };
    const referral = typeof ref === "string" ? ref : undefined;
    const session = await getServerSession(authOptions).catch(() => null);
    if (session?.user?.email?.trim().toLowerCase() === normalizedEmail) {
      return await activatePriceAlert(request, { ref: referral });
    }

    await requestPriceAlertConfirmation(request, lang === "en" ? "en" : "fr", referral);
    return NextResponse.json({ ok: true, pending: true }, { status: 202 });
  } catch (err) {
    logError("[api/alerts] POST", err);
    return NextResponse.json({ error: "Price alert service is temporarily unavailable." }, { status: 503 });
  }
}

// GET /api/alerts — list active alerts for the email verified by the bearer token
export async function GET(req: NextRequest) {
  const limited = await rateLimitResponse(req, {
    namespace: "api:alerts:get",
    limit: 30,
    windowSeconds: 60,
  });
  if (limited) return limited;

  try {
    // Extract token from Authorization header (Bearer scheme)
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    // Reject if token was passed via query params (legacy insecure method)
    if (req.nextUrl.searchParams.has("token")) {
      logError("[api/alerts] GET: token passed via query param (insecure)", new Error("Token in query params"));
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const requestedEmail = req.nextUrl.searchParams.get("email");
    const email = requestedEmail === null ? getManageAlertsEmail(token) : requestedEmail.trim().toLowerCase();
    if (!email || (requestedEmail !== null && !verifyManageAlertsToken(email, token))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const alerts = await getAlertsByEmail(email);
    return NextResponse.json({ alerts, email }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    logError("[api/alerts] GET", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PATCH /api/alerts — update notification frequency for an alert (token in Authorization header)
export async function PATCH(req: NextRequest) {
  const limited = await rateLimitResponse(req, {
    namespace: "api:alerts:patch",
    limit: 20,
    windowSeconds: 60 * 60,
  });
  if (limited) return limited;

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const { id, notifFrequency } = body;

    if (!id || !notifFrequency) {
      return NextResponse.json(
        { error: "Missing required fields: id, notifFrequency" },
        { status: 400 }
      );
    }

    if (!(["instant", "daily", "weekly"] as const).includes(notifFrequency)) {
      return NextResponse.json(
        { error: "notifFrequency must be instant, daily, or weekly" },
        { status: 400 }
      );
    }

    const alert = await getAlertById(id);
    if (!alert) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }

    // Extract token from Authorization header (Bearer scheme)
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    // Reject if token was passed via body (legacy insecure method)
    if ("token" in body) {
      logError("[api/alerts] PATCH: token passed in body (insecure)", new Error("Token in body"));
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!verifyManageAlertsToken(alert.email, token)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ok = await updateAlertFrequency(id, notifFrequency as "instant" | "daily" | "weekly");
    if (!ok) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    logError("[api/alerts] PATCH", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/alerts?id=xxx — deactivate an alert owned by the bearer token holder
export async function DELETE(req: NextRequest) {
  const limited = await rateLimitResponse(req, {
    namespace: "api:alerts:delete",
    limit: 20,
    windowSeconds: 60 * 60,
  });
  if (limited) return limited;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id param" }, { status: 400 });
  }

  // Extract token from Authorization header (Bearer scheme)
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  // Reject if token was passed via query params (legacy insecure method)
  if (req.nextUrl.searchParams.has("token")) {
    logError("[api/alerts] DELETE: token passed via query param (insecure)", new Error("Token in query params"));
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const requestedEmail = req.nextUrl.searchParams.get("email");
  const email = requestedEmail === null ? getManageAlertsEmail(token) : requestedEmail.trim().toLowerCase();
  if (!email || (requestedEmail !== null && !verifyManageAlertsToken(email, token))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { deactivateAlert } = await import("@/lib/alerts");
    const alert = await getAlertById(id);
    if (!alert || alert.email !== email) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }
    const ok = await deactivateAlert(id);
    if (!ok) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    logError("[api/alerts] DELETE", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
