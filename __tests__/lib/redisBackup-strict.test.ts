const mockSmembers = jest.fn();
const mockGet = jest.fn();
const mockKeys = jest.fn();
const mockLrange = jest.fn();
const mockZrange = jest.fn();

jest.mock("@/lib/redis", () => ({
  redisKeyPrefix: () => "test",
  strictRedisSmembers: (...args: unknown[]) => mockSmembers(...args),
  strictRedisGet: (...args: unknown[]) => mockGet(...args),
  strictRedisKeys: (...args: unknown[]) => mockKeys(...args),
  strictRedisLrange: (...args: unknown[]) => mockLrange(...args),
  strictRedisZrange: (...args: unknown[]) => mockZrange(...args),
}));

import { buildCriticalRedisBackup } from "@/lib/redisBackup";

describe("critical Redis backup reads", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSmembers.mockResolvedValue([]);
    mockGet.mockResolvedValue(null);
    mockKeys.mockResolvedValue([]);
    mockLrange.mockResolvedValue([]);
    mockZrange.mockResolvedValue([]);
  });

  it("can export a genuinely empty dataset", async () => {
    const backup = await buildCriticalRedisBackup(new Date("2026-11-05T06:30:00Z"));
    expect(backup.counts.priceAlerts).toBe(0);
    expect(backup.counts.b2bLeads).toBe(0);
  });

  it("rejects a mid-export outage rather than mailing a partial snapshot", async () => {
    mockSmembers.mockImplementation(async (key: string) => {
      if (key === "keza:alerts:routes") return ["DSS:CDG"];
      if (key === "keza:alerts:route:DSS:CDG") throw new Error("redis unavailable");
      return [];
    });

    await expect(buildCriticalRedisBackup()).rejects.toThrow("redis unavailable");
  });

  it("records indexed alert IDs whose values are missing without dropping other backup data", async () => {
    mockSmembers.mockImplementation(async (key: string) => {
      if (key === "keza:alerts:routes") return ["DSS:CDG"];
      if (key === "keza:alerts:route:DSS:CDG") return ["present", "expired"];
      return [];
    });
    mockGet.mockImplementation(async (key: string) =>
      key === "keza:alert:present" ? { id: "present", active: true } : null);
    mockLrange.mockResolvedValue([{ company: "Example" }]);

    const backup = await buildCriticalRedisBackup();

    expect(backup.sources.priceAlerts.alerts).toEqual([{ id: "present", value: { id: "present", active: true } }]);
    expect(backup.sources.priceAlerts.missingAlertIds).toEqual(["expired"]);
    expect(backup.sources.priceAlerts.routeIndexes[0].alertIds).toEqual(["present", "expired"]);
    expect(backup.counts.missingPriceAlerts).toBe(1);
    expect(backup.counts.b2bLeads).toBe(1);
  });
});
