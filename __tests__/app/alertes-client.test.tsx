import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { AlertesClient } from "@/app/alertes/AlertesClient";
import type { PriceAlert } from "@/lib/alerts";
import { readFileSync } from "fs";
import path from "path";

jest.mock("@/components/Header", () => ({
  Header: ({ lang }: { lang: "fr" | "en" }) => <header>Header {lang}</header>,
}));

jest.mock("@/components/Footer", () => ({
  Footer: ({ lang }: { lang: "fr" | "en" }) => <footer>Footer {lang}</footer>,
}));

jest.mock("@/components/PushAlertButton", () => ({
  PushAlertButton: () => <div>Push alerts</div>,
}));

jest.mock("@/components/ReferralCard", () => ({
  ReferralCard: () => <div>Referral card</div>,
}));

jest.mock("@/components/MilesValueScore", () => ({
  MilesValueScore: () => <div>Miles score</div>,
}));

jest.mock("@/hooks/useProfile", () => ({
  useProfile: () => ({ profile: { programs: [] } }),
}));

const mockUseProAccess = jest.fn(() => ({
  isActive: false,
  loading: false,
  error: null,
}));

jest.mock("@/hooks/useProAccess", () => ({
  useProAccess: () => mockUseProAccess(),
}));

const makeAlert = (id: string, from: string, to: string): PriceAlert => ({
  id,
  email: "solo@example.com",
  from,
  to,
  cabin: "economy",
  basePrice: 500,
  targetPrice: 450,
  createdAt: "2026-09-01T00:00:00.000Z",
  notifCount: 0,
  active: true,
  notifFrequency: "instant",
});

describe("AlertesClient", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, "", "/alertes");
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({
        alerts: [
          makeAlert("a1", "DSS", "CDG"),
          makeAlert("a2", "DSS", "JFK"),
          makeAlert("a3", "DSS", "DXB"),
        ],
      }),
    });
  });

  it.each([
    "/alertes?email=Solo%40Example.com&token=manage-token&renew=a1#alerts",
    "/alertes?token=manage-token&renew=a1#alerts",
  ])("removes management credentials after reading %s", async (url) => {
    window.history.replaceState(
      {},
      "",
      url
    );

    render(<AlertesClient />);

    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      "/alertes?renew=a1#alerts"
    );
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/alerts",
        { headers: { Authorization: "Bearer manage-token" } }
      );
    });
  });

  it("starts in English and links free users to the localized Pro page", async () => {
    localStorage.setItem("keza:alertes:email", "solo@example.com");
    localStorage.setItem("keza:alertes:token", "manage-token");

    render(<AlertesClient initialLang="en" />);

    expect(screen.getByRole("heading", { name: "My price alerts" })).toBeInTheDocument();
    expect(screen.getByText(/3 active alerts are free/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Unlimited alerts with a Pro subscription" })).toHaveAttribute("href", "/en/pro");
    expect(screen.queryByText(/multi-passenger alerts/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("3 active alert(s)")).toBeInTheDocument();
    });

    expect(screen.getByText("Pro plan")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Unlock Xalifly Pro →" })).toHaveAttribute(
      "href",
      "/en/pro"
    );
  });

  it("discards a revoked manage token and offers a fresh link", async () => {
    localStorage.setItem("keza:alertes:email", "solo@example.com");
    localStorage.setItem("keza:alertes:token", "legacy-token");
    (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 401 });

    render(<AlertesClient />);

    await waitFor(() => {
      expect(localStorage.getItem("keza:alertes:token")).toBeNull();
      expect(screen.getByText(/demandez un nouveau lien/i)).toBeInTheDocument();
    });
    expect(screen.queryByText("3 alerte(s) active(s)")).not.toBeInTheDocument();
  });

  it("keeps the alerts management surface free of visible emoji-led UI", () => {
    const source = readFileSync(path.join(process.cwd(), "app/alertes/AlertesClient.tsx"), "utf8");
    expect(source).not.toMatch(/[🔔✅🎉⚡📅📆]/u);
  });
});
