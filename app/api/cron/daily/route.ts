import { NextResponse } from "next/server";
import { hasCronSecret } from "@/lib/auth";

export async function GET(request: Request): Promise<NextResponse> {
  if (!hasCronSecret(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(
    { ok: false, error: "Daily fan-out retired; use the individually scheduled cron jobs." },
    { status: 410 },
  );
}
