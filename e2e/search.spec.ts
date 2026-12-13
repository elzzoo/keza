/**
 * e2e/search.spec.ts
 *
 * End-to-end tests for the core Xalifly value proposition:
 *   search → flight results → recommendation (USE_MILES / USE_CASH)
 *
 * UI searches use a fixture for DSS → CDG. API tests that require actual
 * fares run only with RUN_LIVE_SEARCH_E2E=1 and configured providers.
 */

import { test, expect, type APIResponse, type Page } from "@playwright/test";

// The app service worker forwards API requests outside page.route().
test.use({ serviceWorkers: "block" });

// ── Shared fixtures ──────────────────────────────────────────────────────────

/** A date far enough in the future to find flights (45 days from test run). */
function futureDate(daysAhead = 45): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().split("T")[0]!;
}

const SEARCH_DATE = futureDate(45);
const liveSearchEnabled = process.env.RUN_LIVE_SEARCH_E2E === "1";
const liveSearchSkipReason = "Requires live supplier credentials and fares (RUN_LIVE_SEARCH_E2E=1)";

test.beforeEach(async ({ context, baseURL }) => {
  const appOrigin = new URL(baseURL!).origin;
  await context.route(/^https?:\/\//, route =>
    new URL(route.request().url()).origin === appOrigin ? route.fallback() : route.abort()
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// 1. API LAYER — /api/search
// ─────────────────────────────────────────────────────────────────────────────

test.describe("POST /api/search — response shape & business rules", () => {
  test.skip(!liveSearchEnabled, liveSearchSkipReason);
  let response: APIResponse;
  let body: { results: Record<string, unknown>[]; partial?: boolean; error?: string };

  // Run one search once and share across the describe block.
  test.beforeAll(async ({ request }) => {
    response = await request.post("/api/search", {
      data: {
        from:     "DSS",
        to:       "CDG",
        date:     SEARCH_DATE,
        cabin:    "economy",
        tripType: "oneway",
        passengers: 1,
        stops:    "any",
      },
      timeout: 40_000,
    });
    body = await response.json();
  });

  test("returns HTTP 200", () => {
    expect(response.status()).toBe(200);
  });

  test("body has a results array", () => {
    expect(Array.isArray(body.results)).toBe(true);
  });

  test("returns at least one flight result for DSS→CDG", () => {
    expect(body.results.length).toBeGreaterThan(0);
  });

  test("every result has required fields: from, to, totalPrice, recommendation", () => {
    for (const r of body.results) {
      expect(r).toHaveProperty("from", "DSS");
      expect(r).toHaveProperty("to", "CDG");
      expect(typeof r["totalPrice"]).toBe("number");
      expect(["USE_MILES", "USE_CASH"]).toContain(r["recommendation"]);
    }
  });

  test("cashCost equals totalPrice on every result", () => {
    for (const r of body.results) {
      expect(r["cashCost"]).toBe(r["totalPrice"]);
    }
  });

  test("cashCost is never zero or negative", () => {
    for (const r of body.results) {
      expect(r["cashCost"] as number).toBeGreaterThan(0);
    }
  });

  test("savings sign is consistent with recommendation", () => {
    for (const r of body.results) {
      const savings       = r["savings"] as number;
      const recommendation = r["recommendation"] as string;
      const cashCost      = r["cashCost"] as number;
      const milesCost     = r["milesCost"] as number;

      if (recommendation === "USE_MILES") {
        // Miles cheaper: milesCost < cashCost → savings > 0
        expect(milesCost).toBeLessThan(cashCost);
        expect(savings).toBeGreaterThan(0);
      } else {
        // USE_CASH: either no miles option, or miles more expensive
        expect(savings).toBeLessThanOrEqual(0);
      }
    }
  });

  test("at least one USE_MILES result exists (DSS→CDG is a high-value miles route)", () => {
    const milesWins = body.results.filter((r) => r["recommendation"] === "USE_MILES");
    expect(milesWins.length).toBeGreaterThan(0);
  });

  test("every USE_MILES result has milesOptions with at least one entry", () => {
    const milesWins = body.results.filter((r) => r["recommendation"] === "USE_MILES");
    for (const r of milesWins) {
      const opts = r["milesOptions"] as unknown[];
      expect(Array.isArray(opts)).toBe(true);
      expect(opts.length).toBeGreaterThan(0);
    }
  });

  test("non-supplemental results have at least one miles programme", () => {
    // Supplemental/synthetic results (isSupplemental: true) are price-indicator
    // cards with no milesOptions — that's intentional. All real results must have
    // at least one programme in milesOptions so the comparison is meaningful.
    const realResults = body.results.filter((r) => !r["isSupplemental"]);
    expect(realResults.length).toBeGreaterThan(0); // sanity: at least one real result
    for (const r of realResults) {
      const opts = (r["milesOptions"] as unknown[]) ?? [];
      expect(opts.length).toBeGreaterThan(0);
    }
  });

  test("at least one result has a DIRECT milesOption", () => {
    // Every result from a named airline should have at least one DIRECT option
    // (the flagship program for that carrier).
    const hasAnyDirect = body.results.some((r) => {
      const opts = (r["milesOptions"] as Array<{ type: string }>) ?? [];
      return opts.some((o) => o.type === "DIRECT");
    });
    expect(hasAnyDirect).toBe(true);
  });

  test("every milesOption has milesRequired > 0 and taxes ≥ 0", () => {
    for (const r of body.results) {
      const opts = (r["milesOptions"] as Array<{ milesRequired: number; taxes: number }>) ?? [];
      for (const opt of opts) {
        expect(opt.milesRequired).toBeGreaterThan(0);
        expect(opt.taxes).toBeGreaterThanOrEqual(0);
      }
    }
  });

  test("bestOption is the option marked isBestDeal on each USE_MILES result", () => {
    const milesWins = body.results.filter((r) => r["recommendation"] === "USE_MILES");
    for (const r of milesWins) {
      const opts      = r["milesOptions"] as Array<{ isBestDeal: boolean }>;
      const bestDeals = opts.filter((o) => o.isBestDeal);
      expect(bestDeals).toHaveLength(1);
    }
  });

  test("no result has more than 12 milesOptions (display cap)", () => {
    for (const r of body.results) {
      const opts = (r["milesOptions"] as unknown[]) ?? [];
      expect(opts.length).toBeLessThanOrEqual(12);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. API LAYER — input validation
// ─────────────────────────────────────────────────────────────────────────────

test.describe("POST /api/search — input validation", () => {
  test("returns 400 when from/to are missing", async ({ request }) => {
    const res = await request.post("/api/search", {
      data: { date: SEARCH_DATE },
    });
    expect(res.status()).toBe(400);
  });

  test("normalizes lowercase IATA codes (dss → DSS) and returns 200", async ({ request }) => {
    test.skip(!liveSearchEnabled, liveSearchSkipReason);
    // The API normalizes input to uppercase before validation — "dss" is valid.
    const res = await request.post("/api/search", {
      data: { from: "dss", to: "cdg", date: SEARCH_DATE },
    });
    // 200 (normalized) or 429 (rate limit in test) — never 400 for case mismatch
    expect([200, 429]).toContain(res.status());
  });

  test("returns 400 for truly invalid IATA codes (numbers, wrong length)", async ({ request }) => {
    const res = await request.post("/api/search", {
      data: { from: "D1S", to: "CDG", date: SEARCH_DATE },
    });
    expect(res.status()).toBe(400);
  });

  test("returns 400 when date is missing", async ({ request }) => {
    const res = await request.post("/api/search", {
      data: { from: "DSS", to: "CDG" },
    });
    expect(res.status()).toBe(400);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Shared mock response — a realistic FlightResult payload for DSS→CDG.
// Used by UI tests so they don't depend on live API keys in local dev.
// ─────────────────────────────────────────────────────────────────────────────

const MOCK_SEARCH_RESULTS = {
  results: [
    {
      from: "DSS", to: "CDG",
      price: 650, totalPrice: 650, cashCost: 650,
      airlines: ["Air France"], stops: 0,
      cabin: "economy", tripType: "oneway", passengers: 1,
      milesCost: 370, savings: 280, recommendation: "USE_MILES",
      bestOption: {
        type: "DIRECT", program: "Flying Blue",
        milesRequired: 25000, taxes: 120, totalMilesCost: 370,
        savings: 280, isBestDeal: true,
        valuePerMile: 1.5, milesCost: 375, confidence: "HIGH",
        operatingAirline: "Air France", chartSource: "REAL",
        explanation: "25 000 miles Flying Blue + 120 $ taxes",
      },
      milesOptions: [
        {
          type: "DIRECT", program: "Flying Blue", via: undefined,
          milesRequired: 25000, taxes: 120, totalMilesCost: 370,
          savings: 280, isBestDeal: true,
          valuePerMile: 1.5, milesCost: 375, confidence: "HIGH",
          operatingAirline: "Air France", chartSource: "REAL",
          explanation: "25 000 miles Flying Blue + 120 $ taxes",
        },
        {
          type: "TRANSFER", program: "Flying Blue", via: "Amex MR",
          milesRequired: 25000, taxes: 120, totalMilesCost: 390,
          savings: 260, isBestDeal: false,
          valuePerMile: 1.6, milesCost: 400, confidence: "HIGH",
          operatingAirline: "Air France", chartSource: "REAL",
          explanation: "Transférer 25 000 pts Amex MR → Flying Blue",
        },
      ],
      explanation: "25 000 miles Flying Blue + 120 $ taxes = 370 $, vs 650 $ cash",
      displayMessage: "miles_cheaper | Flying Blue | 25000 mi | save 280",
      disclaimer: "Prix estimé — vérifier sur la compagnie.",
      searchId: "test-e2e-mock",
      optimization: { type: "DIRECT", program: "Flying Blue" },
      source: "TP", priceConfidence: "LOW",
    },
    {
      from: "DSS", to: "CDG",
      price: 580, totalPrice: 580, cashCost: 580,
      airlines: ["Air Senegal"], stops: 0,
      cabin: "economy", tripType: "oneway", passengers: 1,
      milesCost: 700, savings: -120, recommendation: "USE_CASH",
      bestOption: null,
      milesOptions: [
        {
          type: "ALLIANCE", program: "Flying Blue", via: undefined,
          milesRequired: 25000, taxes: 80, totalMilesCost: 700,
          savings: -120, isBestDeal: true,
          valuePerMile: 1.5, milesCost: 375, confidence: "HIGH",
          operatingAirline: "Air Senegal", chartSource: "REAL",
          explanation: "25 000 miles Flying Blue + 80 $ taxes",
        },
      ],
      explanation: "Cash moins cher — 580 $ vs 700 $ avec les miles.",
      displayMessage: "cash_cheaper | save 120",
      disclaimer: "Prix estimé — vérifier sur la compagnie.",
      searchId: "test-e2e-mock",
      optimization: { type: "CASH" },
      source: "TP", priceConfidence: "LOW",
    },
  ],
  partial: false,
};

/**
 * Intercept the search request and return mock data instantly.
 * SearchForm calls the SSE endpoint /api/search/stream (not /api/search — that
 * plain-JSON route only exists for the API-layer tests further up this file),
 * consuming a stream of `data: {...}\n\n` events. A single "final" event with
 * the mock results is enough to drive the UI the same way a real search would.
 */
async function mockSearch(page: Page, holdResponse?: Promise<void>) {
  await page.route(url => url.pathname === "/api/calendar", route => route.fulfill({ json: { days: [] } }));
  await page.route(url => url.pathname === "/api/search/stream", async route => {
    expect(route.request().method()).toBe("POST");
    await holdResponse;
    const event = `data: ${JSON.stringify({ type: "final", ...MOCK_SEARCH_RESULTS })}\n\n`;
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      headers: { "x-e2e-search": "mocked" },
      body: event,
    });
  });
}

/**
 * Click the submit button. Playwright's default scrollIntoViewIfNeeded lands
 * the button flush with the viewport top, directly under the app's `sticky
 * top-0 z-50` header, which then intercepts the click — so scroll with extra
 * clearance for the header height instead of relying on the default scroll.
 */
async function clickSubmit(page: Page) {
  const submitBtn = page.getByRole("button", { name: /optimiser mon vol|optimize my flight/i });
  await expect(submitBtn).toBeEnabled();
  await submitBtn.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await submitBtn.click();
}

async function submitMockedSearch(page: Page) {
  const [response] = await Promise.all([
    page.waitForResponse(response =>
      new URL(response.url()).pathname === "/api/search/stream" &&
      response.headers()["x-e2e-search"] === "mocked"
    ),
    clickSubmit(page),
  ]);
  return response.request();
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. UI LAYER — search form → results (mocked API)
// ─────────────────────────────────────────────────────────────────────────────

test.describe("Search form → results (UI flow, mocked API)", () => {
  /**
   * Mock the API so UI tests run fast and deterministically in any environment.
   * Structural tests (does the form work? does a card render?) don't need live data.
   */
  test.beforeEach(async ({ page }) => {
    // Skip the first-visit onboarding modal — it appears 1.2s after mount for
    // new profiles and intercepts clicks on the search button underneath it.
    await page.addInitScript(() => {
      localStorage.setItem("keza:visited", "true");
      // Two separate onboarding systems ship in this codebase — OnboardingFlow
      // (gated by keza:visited) and OnboardingWizard (gated by
      // keza_profile.hasOnboarded) — both must be silenced for form tests.
      localStorage.setItem("keza_profile", JSON.stringify({ hasOnboarded: true }));
    });
  });

  test("pre-filled form shows DSS and CDG in the form", async ({ page }) => {
    await page.goto(`/?from=DSS&to=CDG&date=${SEARCH_DATE}&tripType=oneway`);
    await expect(page.getByText("DSS").first()).toBeVisible();
    await expect(page.getByText("CDG").first()).toBeVisible();
  });

  test("clicking search shows a loading indicator until the response arrives", async ({ page }) => {
    let releaseResponse!: () => void;
    await mockSearch(page, new Promise(resolve => { releaseResponse = resolve; }));
    await page.goto(`/?from=DSS&to=CDG&date=${SEARCH_DATE}&tripType=oneway`);

    const search = submitMockedSearch(page);
    try {
      await expect(page.getByRole("button", { name: /recherche en cours|searching/i })).toBeDisabled();
    } finally {
      releaseResponse();
      await search;
    }
    await expect(page.getByRole("tabpanel")).toContainText("Air France");
  });

  test("search returns at least one price after completion", async ({ page }) => {
    await mockSearch(page);
    await page.goto(`/?from=DSS&to=CDG&date=${SEARCH_DATE}&tripType=oneway`);
    await submitMockedSearch(page);

    await expect(page.getByRole("tabpanel").getByText(/\$|€|FCFA|XOF/i).first()).toBeVisible();
  });

  test("USE_MILES card shows savings badge", async ({ page }) => {
    await mockSearch(page);
    await page.goto(`/?from=DSS&to=CDG&date=${SEARCH_DATE}&tripType=oneway`);

    await submitMockedSearch(page);

    // The USE_MILES result should render the "Vous économisez" headline
    await expect(
      page.getByRole("tabpanel").getByText(/économie estimée|vous économisez|you save/i).first()
    ).toBeVisible({ timeout: 10_000 });
  });

  test("Flying Blue appears in results for DSS→CDG", async ({ page }) => {
    await mockSearch(page);
    await page.goto(`/?from=DSS&to=CDG&date=${SEARCH_DATE}&tripType=oneway`);

    await submitMockedSearch(page);

    await expect(page.getByRole("tabpanel").getByText("Flying Blue").filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
  });

  test("USE_CASH result shows cash badge", async ({ page }) => {
    await mockSearch(page);
    await page.goto(`/?from=DSS&to=CDG&date=${SEARCH_DATE}&tripType=oneway`);

    await submitMockedSearch(page);

    await expect(
      page.getByRole("tabpanel").getByText(/cash moins cher|pay cash|paiement cash|billet le moins cher|cash only/i).first()
    ).toBeVisible({ timeout: 10_000 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. UI LAYER — /flights/[route] static route page
// ─────────────────────────────────────────────────────────────────────────────

test.describe("Search from /flights/[route] page", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("keza:visited", "true");
      // Two separate onboarding systems ship in this codebase — OnboardingFlow
      // (gated by keza:visited) and OnboardingWizard (gated by
      // keza_profile.hasOnboarded) — both must be silenced for form tests.
      localStorage.setItem("keza_profile", JSON.stringify({ hasOnboarded: true }));
    });
  });

  test("route page has a search form pre-filled with DSS and CDG", async ({ page }) => {
    await page.goto("/flights/DSS-CDG", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("DSS").first()).toBeVisible();
    await expect(page.getByText("CDG").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: /optimiser mon vol|optimize my flight/i })
    ).toBeVisible();
  });

  test("route page search returns results with Flying Blue (mocked)", async ({ page }) => {
    await mockSearch(page);
    await page.goto("/flights/DSS-CDG", { waitUntil: "domcontentloaded" });

    // The SSR form is enabled before React attaches its handlers. Confirm the
    // one-way toggle took effect before submitting against the one-way fixture.
    await expect(async () => {
      await page.getByRole("button", { name: /^(aller simple|one way)$/i }).click();
      await expect(page.locator("#keza-ret-date")).toHaveCount(0, { timeout: 500 });
    }).toPass({ timeout: 15_000 });
    await page.locator("#keza-dep-date").fill(SEARCH_DATE);

    const request = await submitMockedSearch(page);
    expect(request.postDataJSON()).toMatchObject({
      from: "DSS", to: "CDG", tripType: "oneway", date: SEARCH_DATE,
    });

    await expect(page.getByRole("tabpanel").getByText("Flying Blue").filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
  });
});
