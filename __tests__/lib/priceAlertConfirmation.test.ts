import { createHash } from "node:crypto";
import { requestPriceAlertConfirmation, readPriceAlertConfirmation } from "@/lib/priceAlertConfirmation";
import { sendPriceAlertVerificationEmail } from "@/lib/alerts";
import { strictRedisDeleteIfValue, strictRedisEval, strictRedisGet } from "@/lib/redis";
import { redactSentryEmail } from "@/lib/sentryPrivacy";

jest.mock("@/lib/redis", () => ({
  strictRedisEval: jest.fn(),
  strictRedisGet: jest.fn(),
  strictRedisDeleteIfValue: jest.fn(),
}));
jest.mock("@/lib/alerts", () => ({ sendPriceAlertVerificationEmail: jest.fn() }));

const input = { email: "user@example.com", from: "CDG", to: "JFK", cabin: "economy", currentPrice: 500 };

beforeEach(() => jest.resetAllMocks());

it("reserves only three sends for an address and uses hashed keys and a 24h TTL", async () => {
  const slots = new Map<string, number>();
  jest.mocked(strictRedisEval).mockImplementation(async <T>(_script: string, keys: string[], args: (string | number)[]) => {
    if (keys.length === 1) return 1 as T;
    const count = slots.get(keys[0]) ?? 0;
    expect(args[2]).toBe(86400);
    expect(args[3]).toBe(3600);
    expect(args[4]).toBe(3);
    expect(keys[0]).not.toContain(input.email);
    slots.set(keys[0], count + 1);
    return Number(count < 3) as T;
  });
  await Promise.all(Array.from({ length: 5 }, () => requestPriceAlertConfirmation(input, "en")));
  const sends = jest.mocked(sendPriceAlertVerificationEmail).mock.calls;
  expect(sends).toHaveLength(3);
  const tokens = sends.map(([, , token]) => token);
  expect(new Set(tokens).size).toBe(3);
  for (const token of tokens) {
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    const hash = createHash("sha256").update(token).digest("hex");
    expect(jest.mocked(strictRedisEval).mock.calls.some(([, keys]) => keys[1]?.endsWith(hash))).toBe(true);
  }
});

it("removes the staged request if sending fails", async () => {
  jest.mocked(strictRedisEval).mockResolvedValueOnce(1);
  jest.mocked(sendPriceAlertVerificationEmail).mockRejectedValueOnce(new Error("offline"));
  await expect(requestPriceAlertConfirmation(input, "fr")).rejects.toThrow();
  const [, [, key], args] = jest.mocked(strictRedisEval).mock.calls[0];
  expect(strictRedisDeleteIfValue).toHaveBeenCalledWith(key, args[0]);
  expect(strictRedisEval).toHaveBeenCalledTimes(1);
});

it("rejects invalid, missing, or staged tokens", async () => {
  await expect(readPriceAlertConfirmation("bad-token")).resolves.toBeNull();
  expect(strictRedisGet).not.toHaveBeenCalled();
  jest.mocked(strictRedisGet).mockResolvedValueOnce(null).mockResolvedValueOnce({ ready: false, request: input });
  const token = "a".repeat(64);
  await expect(readPriceAlertConfirmation(token)).resolves.toBeNull();
  await expect(readPriceAlertConfirmation(token)).resolves.toBeNull();
});

it("redacts token fragments, including escaped URLs, and body fields", () => {
  const token = "a".repeat(64);
  const event = {
    url: `https://example.com/alertes/confirmer#token=${token}`,
    encodedUrl: encodeURIComponent(`https://example.com/alertes/confirmer#token=${token}`),
    body: { token },
    serializedBody: JSON.stringify({ token }),
  };
  expect(JSON.stringify(redactSentryEmail(event))).not.toContain(token);
});
