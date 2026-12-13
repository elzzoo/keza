const mockInit = jest.fn();
jest.mock("@sentry/nextjs", () => ({
  init: (...args: unknown[]) => mockInit(...args),
  httpIntegration: jest.fn(),
}));

import "../../sentry.server.config";

it("filters email addresses and alert credentials in Sentry events and traces", () => {
  const options = mockInit.mock.calls[0][0];
  const event = {
    request: {
      url: "https://example.com/alertes?email=visitor%40example.com&token=legacy-token",
      headers: { Authorization: "Bearer private-token", Referer: "/pro?email=visitor@example.com" },
    },
    extra: { email: "visitor@example.com", key: "keza:pro:visitor@example.com", status: 503 },
    breadcrumbs: [{ data: { url: "/connexion?callbackUrl=%2Fpro%3Femail%3Dvisitor%2540example.com" } }],
  };
  for (const filter of [options.beforeSend, options.beforeSendTransaction]) {
    const filtered = JSON.stringify(filter(event));
    expect(filtered).not.toMatch(/visitor|legacy-token|private-token/);
    expect(filtered).toContain("503");
  }
});
