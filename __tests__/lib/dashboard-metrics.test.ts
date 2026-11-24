const mockPrisma = {
  analyticsSearch: {
    aggregate: jest.fn(),
    count: jest.fn(),
    findMany: jest.fn(),
    groupBy: jest.fn(),
  },
  analyticsConversion: { aggregate: jest.fn() },
  analyticsAlert: { aggregate: jest.fn() },
  analyticsDailyMetrics: { findMany: jest.fn() },
  $queryRaw: jest.fn(),
};

jest.mock("@/lib/db", () => ({ getPrismaClient: () => mockPrisma }));

import { getDailySearchVolumes, getKPIMetrics, getRouteMetrics, getUserMetrics } from "@/lib/dashboard/metricsService";

describe("dashboard metrics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("counts actual cache hits rather than all non-null cacheHit values", async () => {
    mockPrisma.analyticsSearch.aggregate.mockResolvedValue({
      _count: 10,
      _avg: { duration: 250 },
    });
    mockPrisma.analyticsConversion.aggregate.mockResolvedValue({
      _count: 2,
      _sum: { conversionValue: 50 },
    });
    mockPrisma.analyticsAlert.aggregate.mockResolvedValue({
      _count: 1,
      _sum: { conversionValue: 0 },
    });
    mockPrisma.analyticsSearch.findMany.mockResolvedValue([{ userId: "user-1" }]);
    mockPrisma.analyticsSearch.count.mockResolvedValue(3);

    const metrics = await getKPIMetrics(30);

    expect(metrics.cacheHitRate).toBe(30);
    expect(metrics.conversionRate).toBe(20);
    expect(metrics.totalRevenue).toBeNull();
    expect(metrics.totalConversions).toBe(2);
    expect(mockPrisma.analyticsConversion.aggregate).toHaveBeenCalledWith({
      _count: true,
      where: { timestamp: { gte: expect.any(Date) } },
    });
    expect(mockPrisma.analyticsSearch.count).toHaveBeenCalledWith({
      where: {
        timestamp: { gte: expect.any(Date) },
        cacheHit: true,
      },
    });
  });

  it("fills missing UTC days with zero while keeping database counts", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-10-16T12:00:00Z"));
    mockPrisma.$queryRaw.mockResolvedValue([
      { date: "2026-10-14", searches: 4 },
      { date: "2026-10-16", searches: 7 },
    ]);

    try {
      expect(await getDailySearchVolumes(3)).toEqual([
        { date: "2026-10-14", searches: 4 },
        { date: "2026-10-15", searches: 0 },
        { date: "2026-10-16", searches: 7 },
      ]);
      expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("does not promote historic client-reported values to route revenue", async () => {
    mockPrisma.analyticsSearch.groupBy
      .mockResolvedValueOnce([{ route: "DSS-CDG", _count: 3 }])
      .mockResolvedValueOnce([]);
    mockPrisma.analyticsConversion.aggregate.mockResolvedValue({
      _count: 1,
      _sum: { conversionValue: 5000 },
    });

    await expect(getRouteMetrics(30, 1)).resolves.toEqual([{
      route: "DSS-CDG",
      searchCount: 3,
      conversionCount: 1,
      totalRevenue: null,
      topProgram: null,
    }]);
    expect(mockPrisma.analyticsConversion.aggregate).toHaveBeenCalledWith({
      _count: true,
      where: { route: "DSS-CDG", timestamp: { gte: expect.any(Date) } },
    });
  });

  it("does not promote cached historic values to daily revenue", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-10-16T12:00:00Z"));
    mockPrisma.analyticsDailyMetrics.findMany.mockResolvedValue([{
      date: new Date("2026-10-16T00:00:00Z"),
      uniqueUsers: 2,
      searchCount: 3,
      conversions: 1,
      totalRevenue: 5000,
    }]);

    try {
      await expect(getUserMetrics(1)).resolves.toEqual([expect.objectContaining({
        date: "2026-10-16",
        totalConversions: 1,
        totalRevenue: null,
      })]);
    } finally {
      jest.useRealTimers();
    }
  });
});
