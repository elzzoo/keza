const mockHasCronSecret = jest.fn();

jest.mock("@/lib/auth", () => ({
  hasCronSecret: (...args: unknown[]) => mockHasCronSecret(...args),
}));

import { GET } from "@/app/api/cron/daily/route";

describe("GET /api/cron/daily", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasCronSecret.mockReturnValue(true);
  });

  it("rejects unauthorized requests", async () => {
    mockHasCronSecret.mockReturnValue(false);

    const res = await GET(new Request("http://localhost/api/cron/daily"));
    const data = await res.json();

    expect(res.status).toBe(401);
    expect(data.ok).toBe(false);
  });

  it("retires the misleading fire-and-forget dispatcher", async () => {
    const res = await GET(new Request("http://localhost/api/cron/daily"));
    const data = await res.json();

    expect(res.status).toBe(410);
    expect(data.ok).toBe(false);
    expect(data.triggered).toBeUndefined();
  });
});
