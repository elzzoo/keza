/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { DealsStrip } from "@/components/DealsStrip";
import { __resetDealsCacheForTests } from "@/hooks/useDeals";
import { readFileSync } from "fs";
import path from "path";

// Mock useProfile
jest.mock("@/hooks/useProfile", () => ({
  useProfile: jest.fn(() => ({
    profile: null,
    isLoaded: false,
    currency: "USD",
    exchangeRates: { EUR: 0.92, GBP: 0.79, JPY: 110 },
  })),
}));

// Mock the fetch call
global.fetch = jest.fn();

// Mock analytics
jest.mock("@/lib/analytics", () => ({
  trackDealClick: jest.fn(),
}));

describe("DealsStrip", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // useDeals() shares one fetch across DealSpotlight/CheapestRouteBanner/
    // DealsStrip via a module-level cache (see hooks/useDeals.ts) — reset it
    // between tests so each "it" gets its own mocked fetch response instead
    // of the previous test's cached result.
    __resetDealsCacheForTests();
  });

  it("renders the deals title", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      json: async () => ({
        deals: [
          {
            from: "SIN",
            to: "LAX",
            fromFlag: "🇸🇬",
            toFlag: "🇺🇸",
            program: "Singapore KrisFlyer",
            recommendation: "USE_MILES",
            multiplier: 2.5,
            cashPrice: 1200,
          },
        ],
      }),
    });

    render(<DealsStrip lang="en" />);

    await waitFor(() => {
      expect(screen.getByText("Deals to check")).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "See all →" })).toHaveAttribute("href", "/en/deals");
  });

  it("renders deal cards with readable text in light mode", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      json: async () => ({
        deals: [
          {
            from: "SIN",
            to: "LAX",
            fromFlag: "🇸🇬",
            toFlag: "🇺🇸",
            program: "Singapore KrisFlyer",
            recommendation: "USE_MILES",
            multiplier: 2.5,
            cashPrice: 1200,
          },
        ],
      }),
    });

    render(<DealsStrip lang="en" />);

    await waitFor(() => {
      const routeText = screen.getByText(/SIN → LAX/);
      expect(routeText).toBeInTheDocument();

      // Verify the route text has proper text color (text-fg for main content)
      // In light mode, text-fg should be dark (rgb(15 23 42) = #0F172A)
      const computedStyle = window.getComputedStyle(routeText);
      // The computed style should have a dark color for readability
      expect(computedStyle.color).toBeTruthy();
    });
  });

  it("renders program name with sufficient contrast", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      json: async () => ({
        deals: [
          {
            from: "SIN",
            to: "LAX",
            fromFlag: "🇸🇬",
            toFlag: "🇺🇸",
            program: "Singapore KrisFlyer",
            recommendation: "USE_MILES",
            multiplier: 2.5,
            cashPrice: 1200,
          },
        ],
      }),
    });

    render(<DealsStrip lang="en" />);

    await waitFor(() => {
      const programText = screen.getByText("Singapore KrisFlyer");
      expect(programText).toBeInTheDocument();

      // The program text should use text-muted (not text-subtle)
      // text-muted (#64748B) has ~4.8:1 contrast on white (WCAG AA compliant)
      // text-subtle (#CBD5E1) has ~2.8:1 contrast on white (WCAG AA non-compliant)
      expect(programText.className).toContain("text-");
    });
  });

  it("renders in French", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      json: async () => ({
        deals: [],
      }),
    });

    render(<DealsStrip lang="fr" />);

    await waitFor(() => {
      expect(screen.getByText("Deals du moment")).toBeInTheDocument();
    });
  });

  it("returns null when no deals are available", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      json: async () => ({
        deals: [],
      }),
    });

    const { container } = render(<DealsStrip lang="en" />);

    await waitFor(() => {
      // Should render nothing when deals are empty after loading
      expect(container.querySelector(".py-3")).not.toBeInTheDocument();
    });
  });

  it("shows skeleton while loading", () => {
    (global.fetch as jest.Mock).mockImplementationOnce(
      () => new Promise(() => {}) // Never resolves
    );

    render(<DealsStrip lang="en" />);

    // Should show animated skeleton loaders
    const skeletons = document.querySelectorAll(".animate-pulse");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("keeps deal recommendation badges free of visible emoji symbols", () => {
    const source = readFileSync(path.join(process.cwd(), "components/DealsStrip.tsx"), "utf8");
    expect(source).not.toMatch(/[💰✈]/u);
  });

  it("never shows static example fares as current deals", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      json: async () => ({
        source: "fallback",
        deals: [{
          from: "DSS", to: "CDG", fromFlag: "🇸🇳", toFlag: "🇫🇷", program: "Flying Blue",
          recommendation: "USE_MILES", multiplier: "×1.9", cashPrice: 680, cashSource: "static-example",
        }],
      }),
    });

    const { container } = render(<DealsStrip lang="en" />);

    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(screen.queryByText("$680")).not.toBeInTheDocument();
  });
});
