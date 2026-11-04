import { authOptions } from "@/lib/auth";
import { grantTrialIfNew } from "@/lib/lemonsqueezy";

jest.mock("@/lib/lemonsqueezy", () => ({
  grantTrialIfNew: jest.fn(),
}));

const mockGrantTrial = grantTrialIfNew as jest.MockedFunction<typeof grantTrialIfNew>;

describe("trial attribution on sign-in", () => {
  beforeEach(() => {
    mockGrantTrial.mockReset();
    mockGrantTrial.mockResolvedValue(true);
  });

  it("grants only when the JWT callback receives a signed-in user", async () => {
    const jwt = authOptions.callbacks?.jwt;
    expect(jwt).toBeDefined();

    await jwt!({ token: {}, user: { id: "user-1", email: "alex@example.com" } } as Parameters<NonNullable<typeof jwt>>[0]);
    await jwt!({ token: { email: "alex@example.com" } } as Parameters<NonNullable<typeof jwt>>[0]);

    expect(mockGrantTrial).toHaveBeenCalledTimes(1);
    expect(mockGrantTrial).toHaveBeenCalledWith("alex@example.com");
  });

  it("does not grant when a session is read", async () => {
    const session = authOptions.callbacks?.session;
    expect(session).toBeDefined();

    await session!({
      session: { user: { email: "alex@example.com" }, expires: new Date(Date.now() + 3600_000).toISOString() },
      token: { email: "alex@example.com" },
    } as Parameters<NonNullable<typeof session>>[0]);

    expect(mockGrantTrial).not.toHaveBeenCalled();
  });
});
