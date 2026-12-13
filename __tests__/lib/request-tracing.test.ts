import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

/**
 * Request Tracing Tests
 * Verifies that requestId is properly generated and forwarded through the request pipeline
 */

describe("Request Tracing", () => {
  it("generates unique requestIds", () => {
    const request = new NextRequest("https://example.test/en");
    const uuid1 = proxy(request).headers.get("x-request-id");
    const uuid2 = proxy(request).headers.get("x-request-id");
    expect(uuid1).not.toBe(uuid2);
    // Verify UUID format (36 chars with dashes)
    expect(uuid1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });

  it("attachRequestContext function exists and is importable", async () => {
    // This verifies the file compiles without errors
    // The actual integration is tested via end-to-end tests
    const tracing = await import("@/lib/tracing");
    expect(tracing.attachRequestContext).toBeDefined();
    expect(typeof tracing.attachRequestContext).toBe("function");
    expect(tracing.getRequestId).toBeDefined();
    expect(typeof tracing.getRequestId).toBe("function");
  });

  it("forwards the request ID, locale and country", () => {
    const { headers } = proxy(new NextRequest("https://example.test/en", {
      headers: { "cf-country": "SN" },
    }));
    expect(headers.get("x-request-id")).toBeTruthy();
    expect(headers.get("x-middleware-request-x-request-id")).toBe(headers.get("x-request-id"));
    expect(headers.get("x-middleware-request-x-locale")).toBe("en");
    expect(headers.get("x-country")).toBe("SN");
  });

  it("generates a traceparent header in OpenTelemetry format", () => {
    const { headers } = proxy(new NextRequest("https://example.test/"));
    const traceparent = headers.get("x-middleware-request-traceparent");
    expect(traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(traceparent?.slice(3, 35)).toBe(headers.get("x-request-id")?.replace(/-/g, ""));
  });

  it("forwards the same CSP nonce to the renderer and the browser, and renews it per request", () => {
    const request = new NextRequest("https://example.test/", { headers: { "x-nonce": "incoming" } });
    const { headers } = proxy(request);
    const nonce = headers.get("x-middleware-request-x-nonce");
    const csp = headers.get("content-security-policy");
    expect(nonce).toBeTruthy();
    expect(nonce).not.toBe("incoming");
    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(headers.get("x-middleware-request-content-security-policy")).toBe(csp);
    expect(proxy(request).headers.get("x-middleware-request-x-nonce")).not.toBe(nonce);
  });

  it("keeps the permanent redirect for English city slugs", () => {
    const response = proxy(new NextRequest("https://example.test/en/flights/paris-dakar"));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://example.test/en/flights/CDG-DSS");
  });
});
