import { NextRequest, NextResponse } from "next/server";

// Booking revenue cannot be accepted from a browser without a verified
// reservation or payment event. No trusted ingestion path exists yet.
export async function POST(_request: NextRequest): Promise<NextResponse> {
  return NextResponse.json(
    { error: "Conversion reporting is unavailable" },
    { status: 410 },
  );
}
