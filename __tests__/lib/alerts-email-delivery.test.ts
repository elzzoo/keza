import { logError } from "@/lib/logger";
import { DefinitiveEmailRejectionError } from "@/lib/emailDeliveryError";
import {
  sendAlertConfirmationEmail,
  sendDigestEmail,
  sendPriceAlertVerificationEmail,
  type PriceAlert,
} from "@/lib/alerts";

const mockSend = jest.fn();
const originalAlertTokenSecret = process.env.ALERT_TOKEN_SECRET;

jest.mock("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({ emails: { send: mockSend } })),
}));
jest.mock("@/lib/logger", () => ({ logError: jest.fn() }));

const alert: PriceAlert = {
  id: "alt_test",
  email: "user@example.com",
  from: "DSS",
  to: "CDG",
  cabin: "economy",
  basePrice: 800,
  targetPrice: 720,
  createdAt: "2026-10-26T00:00:00.000Z",
  notifCount: 0,
  active: true,
  notifFrequency: "instant",
};

beforeEach(() => {
  jest.clearAllMocks();
  process.env.ALERT_TOKEN_SECRET = "test-alert-token-secret";
});

afterAll(() => {
  if (originalAlertTokenSecret === undefined) delete process.env.ALERT_TOKEN_SECRET;
  else process.env.ALERT_TOKEN_SECRET = originalAlertTokenSecret;
});

it("reports a successful confirmation send", async () => {
  mockSend.mockResolvedValue({ data: { id: "email_123" }, error: null, headers: null });

  expect(await sendAlertConfirmationEmail(alert)).toBe(true);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(logError).not.toHaveBeenCalled();
});

it("does not report Resend API rejections as delivered or log their raw message", async () => {
  mockSend.mockResolvedValue({
    data: null,
    error: { name: "rate_limit_exceeded", statusCode: 429, message: "private provider detail" },
    headers: null,
  });

  expect(await sendAlertConfirmationEmail(alert)).toBe(false);
  expect(logError).toHaveBeenCalledWith(
    "[alerts] confirmation email failed:",
    expect.objectContaining({ message: "Email provider outcome uncertain: rate_limit_exceeded (429)" })
  );
  expect(JSON.stringify((logError as jest.Mock).mock.calls)).not.toContain("private provider detail");
});

it("handles a thrown transport error", async () => {
  mockSend.mockRejectedValue(new Error("transport unavailable"));

  expect(await sendAlertConfirmationEmail(alert)).toBe(false);
  expect(logError).toHaveBeenCalledTimes(1);
});

it("surfaces a definitive digest rejection for safe claim release", async () => {
  mockSend.mockResolvedValue({
    data: null,
    error: { name: "validation_error", statusCode: 422, message: "rejected" },
    headers: null,
  });

  await expect(sendDigestEmail(alert.email, [{ alert, currentPrice: 700 }]))
    .rejects.toBeInstanceOf(DefinitiveEmailRejectionError);
  expect(logError).toHaveBeenCalledTimes(1);
});

it("keeps a rate-limit outcome unresolved for digest delivery", async () => {
  mockSend.mockResolvedValue({
    data: null,
    error: { name: "rate_limit_exceeded", statusCode: 429 },
    headers: null,
  });

  expect(await sendDigestEmail(alert.email, [{ alert, currentPrice: 700 }])).toBe(false);
});

it("does not count a provider response without a delivery ID as sent", async () => {
  mockSend.mockResolvedValue({ data: null, error: null });
  expect(await sendDigestEmail(alert.email, [{ alert, currentPrice: 700 }])).toBe(false);
});

it("keeps contradictory provider responses unresolved", async () => {
  mockSend.mockResolvedValue({
    data: { id: "email_accepted" },
    error: { name: "validation_error", statusCode: 422 },
  });
  expect(await sendDigestEmail(alert.email, [{ alert, currentPrice: 700 }])).toBe(false);
});

it("passes the digest idempotency key to Resend", async () => {
  mockSend.mockResolvedValue({ data: { id: "email_123" }, error: null, headers: null });

  expect(await sendDigestEmail(alert.email, [{ alert, currentPrice: 700 }], [], "digest/2026-11-05/user")).toBe(true);
  expect(mockSend).toHaveBeenCalledWith(
    expect.objectContaining({ to: alert.email }),
    { idempotencyKey: "digest/2026-11-05/user" },
  );
});

it.each([
  ["fr", "/alertes/confirmer", "Confirmez votre alerte prix"],
  ["en", "/en/alertes/confirmer", "Confirm your price alert"],
] as const)("sends one localized verification message in %s", async (lang, path, subject) => {
  mockSend.mockResolvedValueOnce({ data: { id: "email_123" }, error: null });
  const token = "a".repeat(64);
  const hash = "b".repeat(64);
  await sendPriceAlertVerificationEmail({ ...alert, currentPrice: 800 }, lang, token, hash);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({
    to: alert.email,
    subject: expect.stringContaining(subject),
    text: expect.stringContaining(`${path}#token=${token}`),
  }), { idempotencyKey: `price-alert-verification/${hash}` });
});

it("propagates a failed verification send so the pending request can be removed", async () => {
  mockSend.mockResolvedValueOnce({ data: null, error: { name: "validation_error", statusCode: 422 } });
  await expect(sendPriceAlertVerificationEmail({ ...alert, currentPrice: 800 }, "fr", "token", "hash"))
    .rejects.toBeInstanceOf(DefinitiveEmailRejectionError);
});
