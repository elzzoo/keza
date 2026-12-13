import { authOptions } from "@/lib/auth";
import { recordTrial } from "@/lib/lemonsqueezy";

jest.mock("@/lib/lemonsqueezy", () => ({
  recordTrial: jest.fn(),
}));

const mockRecordTrial = recordTrial as jest.MockedFunction<typeof recordTrial>;

describe("trial attribution on sign-in", () => {
  beforeEach(() => {
    mockRecordTrial.mockReset();
    mockRecordTrial.mockResolvedValue("granted");
  });

  it("retries for an open session when the database did not answer at sign-in", async () => {
    mockRecordTrial.mockResolvedValueOnce("failed");
    const jwt = authOptions.callbacks!.jwt!;
    const token = await jwt({ token: {}, user: { id: "user-1", email: "alex@example.com" } } as Parameters<typeof jwt>[0]);
    const retried = await jwt({ token } as Parameters<typeof jwt>[0]);
    await jwt({ token: retried } as Parameters<typeof jwt>[0]);
    expect(mockRecordTrial).toHaveBeenCalledTimes(2);
  });

  it("grants only when the JWT callback receives a signed-in user", async () => {
    const jwt = authOptions.callbacks?.jwt;
    expect(jwt).toBeDefined();

    const token = await jwt!({ token: {}, user: { id: "user-1", email: "alex@example.com" } } as Parameters<NonNullable<typeof jwt>>[0]);
    await jwt!({ token } as Parameters<NonNullable<typeof jwt>>[0]);

    expect(mockRecordTrial).toHaveBeenCalledTimes(1);
    expect(mockRecordTrial).toHaveBeenCalledWith("alex@example.com");
  });

  it("does not grant when a session is read", async () => {
    const session = authOptions.callbacks?.session;
    expect(session).toBeDefined();

    await session!({
      session: { user: { email: "alex@example.com" }, expires: new Date(Date.now() + 3600_000).toISOString() },
      token: { email: "alex@example.com" },
    } as Parameters<NonNullable<typeof session>>[0]);

    expect(mockRecordTrial).not.toHaveBeenCalled();
  });
});
