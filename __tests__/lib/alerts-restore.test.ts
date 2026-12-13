import { buildCriticalRedisBackup, type CriticalRedisBackup } from "@/lib/redisBackup";
import * as postgres from "@/lib/alertsPostgres";
import type { PriceAlert } from "@/lib/alerts";

jest.mock("@/lib/redis", () => ({
  redisKeyPrefix: () => "fixture",
  strictRedisSmembers: jest.fn(),
  strictRedisGet: jest.fn(),
  strictRedisKeys: async () => [],
  strictRedisLrange: async () => [],
  strictRedisZrange: async () => [],
}));

const mockRecords = new Map<string, ReturnType<typeof postgres.priceAlertToRecordData>>();
jest.mock("@/lib/db", () => ({
  getPrismaClient: () => ({
    priceAlertRecord: {
      upsert: async ({ create }: { create: ReturnType<typeof postgres.priceAlertToRecordData> }) => {
        mockRecords.set(create.id, create);
      },
      findUnique: async ({ where }: { where: { id: string } }) => mockRecords.get(where.id) ?? null,
      findMany: async ({ where }: { where: { email: string; active: boolean } }) =>
        [...mockRecords.values()].filter((record) => record.email === where.email && record.active === where.active),
    },
  }),
}));

import { strictRedisGet, strictRedisSmembers } from "@/lib/redis";

const active: PriceAlert = {
  id: "alt_fixture", email: "fixture@example.test", from: "DSS", to: "CDG",
  cabin: "business", basePrice: 1210, targetPrice: 980.50,
  createdAt: "2026-09-10T12:00:00.000Z", lastCheckedAt: "2026-09-11T12:00:00.000Z",
  lastPrice: 1030, notifCount: 2, active: true, notifFrequency: "weekly",
  milesAlert: { program: "Flying Blue", targetCpp: 2, baseCpp: 1.5 },
};
const inactive: PriceAlert = { ...active, id: "alt_disabled", active: false, notifFrequency: "daily", milesAlert: undefined };

beforeEach(() => {
  mockRecords.clear();
});

it("restores a serialized export in an empty store and verifies it through the usual readers", async () => {
  jest.mocked(strictRedisSmembers).mockImplementation(async (key) => {
    const values: unknown[] = key === "keza:alerts:routes" ? ["DSS:CDG"]
      : key === "keza:alerts:route:DSS:CDG" ? [active.id, inactive.id] : [];
    return values as never[];
  });
  jest.mocked(strictRedisGet).mockImplementation(async (key) => {
    const value = [active, inactive].find((alert) => key === `keza:alert:${alert.id}`);
    return (value ?? null) as never;
  });
  const backup: CriticalRedisBackup = JSON.parse(JSON.stringify(await buildCriticalRedisBackup()));
  jest.mocked(strictRedisGet).mockRejectedValue(new Error("Redis unavailable during restore"));
  jest.mocked(strictRedisSmembers).mockRejectedValue(new Error("Redis unavailable during restore"));
  expect(mockRecords.size).toBe(0);

  const restore = postgres.restorePriceAlertsToPostgres;
  await expect(restore(backup)).resolves.toMatchObject({ valid: 2, upserted: 2, failed: 0 });
  await expect(postgres.getPriceAlertByIdFromPostgres(active.id)).resolves.toEqual(active);
  await expect(postgres.getPriceAlertByIdFromPostgres(inactive.id)).resolves.toEqual(inactive);
  await expect(postgres.getActivePriceAlertsByEmailFromPostgres(active.email)).resolves.toEqual([active]);

  await expect(restore(backup)).resolves.toMatchObject({ failed: 0 });
  expect(mockRecords.size).toBe(2);
});

it("refuses to upsert a partial archive", async () => {
  jest.mocked(strictRedisSmembers).mockImplementation(async (key) =>
    (key === "keza:alerts:routes" ? ["DSS:CDG"] : [active.id]) as never[]);
  jest.mocked(strictRedisGet).mockResolvedValue(null);

  const backup = await buildCriticalRedisBackup();
  await expect(postgres.restorePriceAlertsToPostgres(backup)).rejects.toThrow("Incomplete");
  expect(mockRecords.size).toBe(0);
});
