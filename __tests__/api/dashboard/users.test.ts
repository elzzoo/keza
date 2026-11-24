import { NextRequest } from "next/server";

const mockGetUserMetrics = jest.fn();
const mockGetKPIMetrics = jest.fn();

jest.mock("@/lib/dashboard/metricsService", () => ({
  getUserMetrics: (...args: unknown[]) => mockGetUserMetrics(...args),
  getKPIMetrics: (...args: unknown[]) => mockGetKPIMetrics(...args),
}));
jest.mock("@/lib/auth", () => ({ hasAdminSession: jest.fn(() => true) }));
jest.mock("@/lib/ratelimit", () => ({ rateLimitResponse: jest.fn(async () => null) }));

import { GET } from "@/app/api/dashboard/users/route";

describe("GET /api/dashboard/users", () => {
  it("keeps verified revenue unavailable despite historical claims", async () => {
    mockGetUserMetrics.mockResolvedValue([{
      date: "2026-10-16",
      totalUsers: 2,
      newUsers: 1,
      activeUsers: 2,
      totalSearches: 3,
      totalConversions: 1,
      totalRevenue: null,
    }]);
    mockGetKPIMetrics.mockResolvedValue({ uniqueUsers: 2 });

    const response = await GET(new NextRequest("http://localhost/api/dashboard/users?days=1"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.summary.totalConversions).toBe(1);
    expect(body.summary.totalRevenue).toBeNull();
    expect(body.dailyBreakdown[0]).toEqual(expect.objectContaining({
      conversions: 1,
      revenue: null,
    }));
  });
});
