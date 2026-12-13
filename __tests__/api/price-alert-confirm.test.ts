import { NextRequest } from "next/server";
import * as confirmation from "@/app/api/alerts/confirm/route";
import { readPriceAlertConfirmation } from "@/lib/priceAlertConfirmation";
import { sendAlertConfirmationEmail } from "@/lib/alerts";
import { strictRedisEval } from "@/lib/redis";
import { processReferralConversion } from "@/lib/referral";

jest.mock("@/lib/priceAlertConfirmation", () => ({ readPriceAlertConfirmation: jest.fn() }));
jest.mock("@/lib/alerts", () => ({
  ...jest.requireActual("@/lib/alerts"),
  sendAlertConfirmationEmail: jest.fn(async () => true),
}));
jest.mock("@/lib/redis", () => ({ prefixRedisKey: (key: string) => key, strictRedisEval: jest.fn() }));
jest.mock("@/lib/proAccess", () => ({ checkProAccess: jest.fn(async () => ({ isPro: false, hasTrial: false })) }));
jest.mock("@/lib/referral", () => ({
  getReferralCredits: jest.fn(async () => 0),
  processReferralConversion: jest.fn(async () => {}),
}));
jest.mock("@/lib/ratelimit", () => ({ rateLimitResponse: jest.fn(async () => null) }));

const token = "a".repeat(64);
const key = "keza:alerts:pending:hash";
const request = () => new NextRequest("http://localhost/api/alerts/confirm", {
  method: "POST", body: JSON.stringify({ token }),
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(readPriceAlertConfirmation).mockResolvedValue({
    key,
    request: { email: "user@example.com", from: "CDG", to: "JFK", cabin: "economy", currentPrice: 500 },
    ref: "friend",
  });
});

it("offers no GET handler and never creates an expired or unknown request", async () => {
  expect("GET" in confirmation).toBe(false);
  jest.mocked(readPriceAlertConfirmation).mockResolvedValueOnce(null);
  expect((await confirmation.POST(request())).status).toBe(410);
  expect(strictRedisEval).not.toHaveBeenCalled();
});

it("only runs activation side effects for the winning concurrent POST", async () => {
  jest.mocked(strictRedisEval).mockResolvedValueOnce(["created", 0]).mockResolvedValueOnce(["unavailable"]);
  const responses = await Promise.all([confirmation.POST(request()), confirmation.POST(request())]);
  expect(responses.map((r) => r.status).sort()).toEqual([201, 410]);
  for (const [, keys, args] of jest.mocked(strictRedisEval).mock.calls) {
    expect(keys[4]).toBe(key);
    expect(args[4]).toBe(3);
  }
  expect(sendAlertConfirmationEmail).toHaveBeenCalledTimes(1);
  expect(processReferralConversion).toHaveBeenCalledTimes(1);
  expect(processReferralConversion).toHaveBeenCalledWith("user@example.com", "friend");
});

it("returns a retryable error on storage failure, then accepts a new POST", async () => {
  jest.mocked(strictRedisEval).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(["created", 0]);
  expect((await confirmation.POST(request())).status).toBe(503);
  expect(sendAlertConfirmationEmail).not.toHaveBeenCalled();
  expect((await confirmation.POST(request())).status).toBe(201);
});

it.each([
  ["limit", 3, 429, "FREE_LIMIT_REACHED"],
  ["duplicate", "alt_existing", 409, "DUPLICATE_ALERT"],
])("returns a clear result for %s without activation side effects", async (result, detail, status, code) => {
  jest.mocked(strictRedisEval).mockResolvedValueOnce([result, detail]);
  const response = await confirmation.POST(request());
  expect(response.status).toBe(status);
  expect(await response.json()).toMatchObject({ code, error: expect.any(String) });
  expect(sendAlertConfirmationEmail).not.toHaveBeenCalled();
  expect(processReferralConversion).not.toHaveBeenCalled();
});
