import { NextRequest } from "next/server";
import { POST } from "@/app/api/pro/checkout/route";
import { getServerSession } from "next-auth";
import { createCheckoutUrl } from "@/lib/lemonsqueezy";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/lemonsqueezy", () => ({ createCheckoutUrl: jest.fn() }));
jest.mock("@/lib/ratelimit", () => ({ rateLimitResponse: jest.fn(async () => null) }));
jest.mock("@/lib/logger", () => ({ logError: jest.fn() }));

function checkout() {
  return POST(new NextRequest("http://localhost/api/pro/checkout", {
    method: "POST",
    body: JSON.stringify({ email: "other@example.com" }),
  }));
}

beforeEach(() => jest.resetAllMocks());

it("requires a session before calling the payment provider", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await checkout()).status).toBe(401);
  expect(createCheckoutUrl).not.toHaveBeenCalled();
});

it("uses the session email instead of a caller-supplied email", async () => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { email: "owner@example.com" } });
  jest.mocked(createCheckoutUrl).mockResolvedValue("https://checkout.lemonsqueezy.com/checkout");
  expect((await checkout()).status).toBe(200);
  expect(createCheckoutUrl).toHaveBeenCalledWith("owner@example.com", "fr");
});

it("returns English visitors to the English Pro page", async () => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { email: "owner@example.com" } });
  jest.mocked(createCheckoutUrl).mockResolvedValue("https://checkout.lemonsqueezy.com/checkout");
  await POST(new NextRequest("http://localhost/api/pro/checkout", { method: "POST", body: JSON.stringify({ lang: "en" }) }));
  expect(createCheckoutUrl).toHaveBeenCalledWith("owner@example.com", "en");
});

it.each([
  "http://checkout.lemonsqueezy.com/checkout",
  "https://lemonsqueezy.com.example.com/checkout",
  "https://checkout.lemonsqueezy.com:8443/checkout",
  "https://user@checkout.lemonsqueezy.com/checkout",
])(
  "rejects an unsafe provider URL %s", async (url) => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { email: "owner@example.com" } });
    jest.mocked(createCheckoutUrl).mockResolvedValue(url);
    expect((await checkout()).status).toBe(502);
  },
);
