const mockHasCronSecret = jest.fn();
const mockRedisSet = jest.fn();
const mockRedisGet = jest.fn();

jest.mock("@/lib/auth", () => ({
  hasCronSecret: (...args: unknown[]) => mockHasCronSecret(...args),
}));
jest.mock("@/lib/redis", () => ({
  strictRedisSet: (...args: unknown[]) => mockRedisSet(...args),
  strictRedisGet: (...args: unknown[]) => mockRedisGet(...args),
  redis: {
    set: (...args: unknown[]) => mockRedisSet(...args),
    get: (...args: unknown[]) => mockRedisGet(...args),
  },
}));
jest.mock("@/lib/logger", () => ({ logWarn: jest.fn() }));

import { observeDailyCron } from "@/lib/observedCron";
import { DAILY_CRON_JOBS } from "@/lib/cronJobs";
import vercelConfig from "../../vercel.json";

describe("observed daily crons", () => {
  const request = new Request("http://localhost/api/cron/deals");

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date("2026-11-05T06:00:00Z"));
    mockHasCronSecret.mockReturnValue(true);
    mockRedisSet.mockResolvedValue("OK");
    mockRedisGet.mockResolvedValue(null);
  });

  afterEach(() => jest.useRealTimers());

  it("registers every daily job directly without the old fan-out", () => {
    const scheduled = vercelConfig.crons.map((entry) => entry.path);
    expect(scheduled).not.toContain("/api/cron/daily");
    for (const path of DAILY_CRON_JOBS) expect(scheduled).toContain(path);
    expect(new Set(scheduled).size).toBe(scheduled.length);
    for (const entry of vercelConfig.crons) {
      expect(entry.schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
    }
  });

  it("records completion only after the handler resolves", async () => {
    let finish!: (response: Response) => void;
    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    const handler = jest.fn(() => new Promise<Response>((resolve) => {
      finish = resolve;
      markStarted();
    }));
    const run = observeDailyCron("/api/cron/deals", handler);
    const pending = run(request);
    await started;
    expect(mockRedisSet).toHaveBeenCalledWith(
      "cron:daily:lastRun",
      expect.objectContaining({ runId: "2026-11-05", status: "running" }),
      expect.anything(),
    );
    expect(mockRedisSet).not.toHaveBeenCalledWith(
      expect.stringContaining(":lock"),
      expect.anything(),
      expect.objectContaining({ ex: 26 * 60 * 60 }),
    );
    expect(mockRedisSet).not.toHaveBeenCalledWith(
      expect.stringContaining(":job:"),
      expect.objectContaining({ status: "completed" }),
      expect.anything(),
    );
    finish(new Response("done", { status: 200 }));
    const response = await pending;
    expect(response.status).toBe(200);
    expect(mockRedisSet).toHaveBeenCalledWith(
      "cron:daily:runs:2026-11-05:job:api:cron:deals",
      expect.objectContaining({ status: "completed", statusCode: 200 }),
      expect.anything(),
    );
    expect(mockRedisSet).toHaveBeenCalledWith(
      "cron:daily:runs:2026-11-05:job:api:cron:deals:lock",
      expect.any(String),
      { ex: 26 * 60 * 60 },
    );
  });

  it("records non-2xx and thrown failures", async () => {
    const rejected = observeDailyCron("/api/cron/deals", async () => new Response("bad", { status: 500 }));
    await rejected(request);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:"),
      expect.objectContaining({ status: "rejected", statusCode: 500 }),
      expect.anything(),
    );

    const thrown = observeDailyCron("/api/cron/deals", async (): Promise<Response> => { throw new Error("down"); });
    await expect(thrown(request)).rejects.toThrow("down");
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:"),
      expect.objectContaining({ status: "dispatch_error", error: "down" }),
      expect.anything(),
    );
  });

  it("treats an HTTP 200 with failed work as a rejected job", async () => {
    const run = observeDailyCron("/api/cron/deals", async () =>
      Response.json({ ok: false, reason: "no prices fetched" }),
    );
    await run(request);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:"),
      expect.objectContaining({ status: "rejected", statusCode: 200 }),
      expect.anything(),
    );

    const partial = observeDailyCron("/api/cron/prewarm", async () =>
      Response.json({ completed: 9, total: 10, errors: 1 }),
    );
    await partial(request);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:prewarm"),
      expect.objectContaining({ status: "rejected", statusCode: 200 }),
      expect.anything(),
    );
  });

  it("rejects a malformed JSON success response", async () => {
    const run = observeDailyCron("/api/cron/deals", async () =>
      new Response("{not-json", { status: 200, headers: { "content-type": "application/json" } }),
    );
    await run(request);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringContaining(":job:api:cron:deals"),
      expect.objectContaining({ status: "rejected", statusCode: 200 }),
      expect.anything(),
    );
  });

  it("does not let an unauthorized call alter cron state", async () => {
    mockHasCronSecret.mockReturnValue(false);
    const run = observeDailyCron("/api/cron/deals", async () => new Response("no", { status: 401 }));
    expect((await run(request)).status).toBe(401);
    expect(mockRedisSet).not.toHaveBeenCalled();
  });

  it("skips duplicate invocations before starting work", async () => {
    mockRedisSet.mockResolvedValueOnce(null);
    const handler = jest.fn(async () => new Response("unreachable"));
    const run = observeDailyCron("/api/cron/deals", handler);
    const response = await run(request);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual(expect.objectContaining({ ok: false, duplicate: true }));
    expect(handler).not.toHaveBeenCalled();
    expect(mockRedisSet).toHaveBeenCalledTimes(1);
  });

  it("acknowledges a duplicate only after a recorded completion", async () => {
    mockRedisSet.mockResolvedValueOnce(null);
    mockRedisGet.mockResolvedValueOnce({ status: "completed" });
    const handler = jest.fn(async () => new Response("unreachable"));
    const response = await observeDailyCron("/api/cron/deals", handler)(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(expect.objectContaining({ duplicate: true, completed: true }));
    expect(handler).not.toHaveBeenCalled();
  });

  it("does not rerun completed work if its lock expired", async () => {
    mockRedisGet.mockResolvedValueOnce({ status: "completed" });
    const handler = jest.fn(async () => new Response("unreachable"));
    const response = await observeDailyCron("/api/cron/deals", handler)(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(expect.objectContaining({ duplicate: true, completed: true }));
    expect(handler).not.toHaveBeenCalled();
  });

  it("fails closed when the distributed lock is unavailable", async () => {
    mockRedisSet.mockRejectedValueOnce(new Error("redis down"));
    const handler = jest.fn(async () => new Response("unreachable"));
    const response = await observeDailyCron("/api/cron/deals", handler)(request);
    expect(response.status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
  });

  it("fails closed when the completed-state read is unavailable", async () => {
    mockRedisGet.mockRejectedValueOnce(new Error("redis unavailable"));
    const handler = jest.fn(async () => new Response("unreachable"));
    const response = await observeDailyCron("/api/cron/deals", handler)(request);
    expect(response.status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
  });

  it("does not start work when initial state cannot be recorded", async () => {
    mockRedisSet.mockImplementation(async (key: string) => {
      if (key === "cron:daily:lastRun") throw new Error("redis down");
      return "OK";
    });
    const handler = jest.fn(async () => new Response("unreachable"));
    const response = await observeDailyCron("/api/cron/deals", handler)(request);
    expect(response.status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
  });

  it("does not extend the duplicate lock when final-state recording fails", async () => {
    mockRedisSet.mockImplementation(async (key: string, value: { status?: string }) => {
      if (key.endsWith(":job:api:cron:deals") && value.status === "completed") {
        throw new Error("redis down");
      }
      return "OK";
    });
    const run = observeDailyCron("/api/cron/deals", async () => new Response("done"));
    const response = await run(request);
    expect(response.status).toBe(503);
    expect(mockRedisSet).not.toHaveBeenCalledWith(
      expect.stringContaining(":lock"),
      expect.anything(),
      { ex: 26 * 60 * 60 },
    );
  });
});
