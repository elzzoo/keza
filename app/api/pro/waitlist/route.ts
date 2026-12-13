import { NextRequest, NextResponse } from "next/server";
import { redis } from "@/lib/redis";
import { rateLimitResponse } from "@/lib/ratelimit";
import { isValidEmail } from "@/lib/validate";
import { Resend } from "resend";
import { logError, logWarn } from "@/lib/logger";
import { hasAdminSecret, hasAdminSession } from "@/lib/auth";
import { SITE_URL } from "@/lib/siteConfig";

const WAITLIST_KEY = "keza:pro:waitlist";
const BASE_URL = SITE_URL;
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL ?? "Xalifly <onboarding@resend.dev>";

export async function POST(req: NextRequest) {
  const limited = await rateLimitResponse(req, {
    namespace: "api:pro:waitlist",
    limit: 5,
    windowSeconds: 60 * 60,
  });
  if (limited) return limited;

  try {
    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Email invalide" }, { status: 400 });
    }

    // Store in Redis sorted set (score = timestamp for ordering)
    const score = Date.now();
    await redis.zadd(WAITLIST_KEY, { score, member: email });

    // Send confirmation email (fire-and-forget, logged on failure)
    const resend = new Resend(process.env.RESEND_API_KEY);
    resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: "✅ Vous êtes sur la liste d'attente Xalifly Pro",
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:500px;margin:0 auto;background:#0a0a0f;color:#e2e8f0;border-radius:16px;overflow:hidden;">
          <div style="background:linear-gradient(135deg,#1e3a5f,#0a0a1a);padding:24px;text-align:center;">
            <h1 style="margin:0;font-size:24px;"><span style="color:#3b82f6;">Xali</span><span style="color:#e2e8f0;">fly</span> <span style="color:#f59e0b;font-size:18px;">Pro</span></h1>
          </div>
          <div style="padding:24px;">
            <p style="margin:0 0 16px;font-size:15px;font-weight:600;">Vous êtes sur la liste ✅</p>
            <p style="margin:0 0 16px;font-size:14px;color:#94a3b8;">
              Nous vous contacterons en priorité dès que Xalifly Pro sera disponible.<br/>
              Vous aurez accès à des alertes illimitées, à des notifications sur plusieurs appareils et à l'historique complet des prix.
            </p>
            <div style="background:#1a1a2e;border-radius:12px;padding:16px;margin-bottom:16px;">
              <p style="margin:0;font-size:13px;color:#64748b;">Ce qui vous attend avec Xalifly Pro :</p>
              <ul style="margin:8px 0 0;padding-left:16px;color:#94a3b8;font-size:13px;line-height:1.8;">
                <li>Alertes illimitées (vs 3 en gratuit)</li>
                <li>Notifications push sur tous vos appareils</li>
                <li>Historique des prix sur 6 mois</li>
                <li>Alertes multi-passagers</li>
              </ul>
            </div>
            <a href="${BASE_URL}" style="display:block;text-align:center;background:#1e3a5f;color:#94a3b8;text-decoration:none;padding:12px;border-radius:12px;font-size:13px;border:1px solid #2d4a6f;">
              Retourner sur Xalifly →
            </a>
          </div>
        </div>
      `,
    }).catch((err) => {
      logWarn("[api/pro/waitlist] Failed to send waitlist confirmation email", String(err), { email });
    });

    const position = await redis.zrank(WAITLIST_KEY, email);

    return NextResponse.json({
      ok: true,
      position: position !== null ? position + 1 : null,
    }, { status: 201 });
  } catch (err) {
    logError("[api/pro/waitlist]", err);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}

// GET — count waitlist size (for admin)
export async function GET(req: NextRequest) {
  if (!hasAdminSession(req) && !hasAdminSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const count = await redis.zcard(WAITLIST_KEY);
    return NextResponse.json({ count });
  } catch (err) {
    logError("[api/pro/waitlist] GET", err);
    return NextResponse.json({ error: "Erreur" }, { status: 500 });
  }
}
