import "server-only";
import { NextResponse } from "next/server";
import { createAlertWithinQuota, sendAlertConfirmationEmail, type CreatePriceAlertParams } from "@/lib/alerts";
import { logError } from "@/lib/logger";
import { checkProAccess } from "@/lib/proAccess";
import { getReferralCredits, processReferralConversion } from "@/lib/referral";

export function invalidPriceAlertConfirmation() {
  return NextResponse.json({
    error: "This confirmation link has expired or already been used.",
    code: "INVALID_CONFIRMATION",
  }, { status: 410 });
}

export async function activatePriceAlert(
  request: CreatePriceAlertParams,
  options: { ref?: string; pendingKey?: string },
) {
  const { email } = request;
  const [proAccess, referralCredits] = await Promise.all([
    checkProAccess(email),
    getReferralCredits(email),
  ]);
  const limit = 3 + (Number.isSafeInteger(referralCredits) ? Math.max(0, referralCredits) : 0);
  // Paid access follows the verified address. Trial access still requires a
  // matching signed-in account, which is the immediate-creation path.
  const unlimited = proAccess.isPro || (!options.pendingKey && proAccess.hasTrial);
  const result = await createAlertWithinQuota(request, unlimited ? null : limit, options.pendingKey);

  if (result.status === "unavailable") return invalidPriceAlertConfirmation();
  if (result.status === "limit") {
    return NextResponse.json({
      error: `Limite atteinte (${limit} alertes maximum). Parrainez des amis ou passez en Pro pour débloquer plus d'alertes.`,
      code: "FREE_LIMIT_REACHED",
      limit,
      current: result.current,
    }, { status: 429 });
  }
  if (result.status === "duplicate") {
    return NextResponse.json({
      error: "Alert already exists for this route and cabin",
      code: "DUPLICATE_ALERT",
      existingId: result.existingId,
    }, { status: 409 });
  }

  const { alert, first } = result;
  const effects: Promise<unknown>[] = [
    sendAlertConfirmationEmail(alert).catch((err) => logError("[api/alerts] activation email", err)),
  ];
  if (options.ref && first) {
    effects.push(processReferralConversion(email, options.ref).catch(() => {}));
  }
  // Confirmation waits for the existing notifications and referral processing.
  // The signed-in path retains its immediate response.
  if (options.pendingKey) await Promise.all(effects);
  return NextResponse.json({ ok: true, alert }, { status: 201 });
}
