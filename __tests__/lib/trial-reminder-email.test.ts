import { sendTrialReminderEmail } from "@/lib/resend";

const mockSend = jest.fn();
jest.mock("resend", () => ({
  Resend: jest.fn(() => ({ emails: { send: (...args: unknown[]) => mockSend(...args) } })),
}));

it("rejects a Resend error so the reminder stays pending", async () => {
  mockSend.mockResolvedValue({ data: null, error: { name: "validation_error" } });
  await expect(sendTrialReminderEmail("trial@example.com")).rejects.toThrow();
});
