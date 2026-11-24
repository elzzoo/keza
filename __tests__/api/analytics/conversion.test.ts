import { NextRequest } from "next/server";

const mockRecordConversionEvent = jest.fn();
jest.mock("@/lib/analytics/eventService", () => ({
  recordConversionEvent: (...args: unknown[]) => mockRecordConversionEvent(...args),
}));

import { POST } from "@/app/api/analytics/conversion/route";

describe("POST /api/analytics/conversion", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    { userId: "attacker", route: "CDG-DKR", priceUSD: 1500, conversionValue: 10000, pricingSource: "DUFFEL" },
    { userId: "victim", route: "CDG-DKR", priceUSD: 1500, conversionValue: 10000, pricingSource: "DUFFEL", bookingReference: "FAKE123" },
    {},
  ])("rejects an unverified conversion without persisting it", async (body) => {
    const request = new NextRequest("http://localhost/api/analytics/conversion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const response = await POST(request);

    expect(response.status).toBe(410);
    expect(await response.json()).toEqual({ error: "Conversion reporting is unavailable" });
    expect(mockRecordConversionEvent).not.toHaveBeenCalled();
  });
});
