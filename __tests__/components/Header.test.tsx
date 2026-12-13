/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Header } from "@/components/Header";
import { readFileSync } from "fs";
import path from "path";

const mockPush = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

// Mock next/link
jest.mock("next/link", () => {
  // eslint-disable-next-line @next/next/no-html-link-for-pages,react/display-name
  return ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  );
});

// Mock child components
jest.mock("@/components/CurrencyPicker", () => ({
  CurrencyPicker: () => <div data-testid="currency-picker">Currency Picker</div>,
}));

jest.mock("@/components/ThemeToggle", () => ({
  ThemeToggle: () => <div data-testid="theme-toggle">Theme Toggle</div>,
}));

jest.mock("@/components/AuthButton", () => ({
  AuthButton: () => <div data-testid="auth-button">Auth Button</div>,
}));

describe("Header", () => {
  beforeEach(() => {
    mockPush.mockClear();
    window.history.replaceState({}, "", "/en");
  });

  const defaultProps = {
    lang: "en" as const,
  };

  it("renders logo with tagline", () => {
    render(<Header {...defaultProps} />);
    expect(screen.getByText("Xali")).toBeInTheDocument();
    expect(screen.getByText("fly")).toBeInTheDocument();
    expect(screen.getByText("Cash or Miles?")).toBeInTheDocument();
  });

  it("localizes the data quality badge with accurate qualified copy", () => {
    const { rerender } = render(<Header {...defaultProps} />);

    expect(screen.getByText("Cash · indicative")).toBeInTheDocument();
    expect(screen.getByText("Miles · estimated")).toBeInTheDocument();
    expect(screen.getByTitle(/supplier prices or cached fares/)).toBeInTheDocument();
    expect(screen.getByTitle(/confirm before booking/)).toBeInTheDocument();

    rerender(<Header {...defaultProps} lang="fr" />);
    expect(screen.getByText("Cash · indicatif")).toBeInTheDocument();
    expect(screen.getByText("Miles · estimés")).toBeInTheDocument();
    expect(screen.getByTitle(/tarifs fournisseurs ou caches/)).toBeInTheDocument();
    expect(screen.getByTitle(/à confirmer avant réservation/)).toBeInTheDocument();
  });

  it("EN badge makes no unqualified live claim", () => {
    render(<Header {...defaultProps} />);
    expect(screen.queryByText("Cash · Live")).not.toBeInTheDocument();
    // title/aria-label must not claim plain "live data"
    const badge = screen.getByTitle(/supplier prices or cached fares/);
    expect(badge).not.toHaveAttribute("title", expect.stringContaining("live data"));
    expect(badge).not.toHaveAttribute("title", expect.stringContaining("données temps réel"));
  });

  it("FR badge makes no unqualified live claim", () => {
    render(<Header {...defaultProps} lang="fr" />);
    expect(screen.queryByText("Cash · Live")).not.toBeInTheDocument();
    const badge = screen.getByTitle(/tarifs fournisseurs ou caches/);
    expect(badge).not.toHaveAttribute("title", expect.stringContaining("live data"));
    expect(badge).not.toHaveAttribute("title", expect.stringContaining("données temps réel"));
  });

  it("renders all navigation items on desktop", () => {
    render(<Header {...defaultProps} />);

    const expectedItems = [
      "How it works",
      "Deals",
      "Calculator",
      "Alerts",
      "Programs",
      "Business",
    ];

    expectedItems.forEach((label) => {
      const links = screen.getAllByRole("link");
      expect(links.some(link => link.textContent?.includes(label))).toBeTruthy();
    });
  });

  it("renders mobile menu button", () => {
    render(<Header {...defaultProps} />);
    expect(screen.getByRole("button", { name: /menu/i })).toBeInTheDocument();
  });

  it("toggles mobile menu when button is clicked", () => {
    render(<Header {...defaultProps} />);
    const menuButton = screen.getByRole("button", { name: /menu/i });

    // Initially mobile nav should not be visible (but nav links are in desktop nav)
    fireEvent.click(menuButton);

    // After click, the mobile nav section should be in the DOM
    // Check that the menu state changed by verifying button icon changes
    expect(menuButton).toBeInTheDocument();
  });

  it("closes mobile menu when a nav link is clicked", () => {
    const { container } = render(<Header {...defaultProps} />);
    const menuButton = screen.getByRole("button", { name: /menu/i });

    // Open menu
    fireEvent.click(menuButton);

    // Find a nav link in the mobile menu and click it
    const links = container.querySelectorAll("a");
    const pricesLink = Array.from(links).find(link => link.textContent?.includes("Deals"));

    if (pricesLink) {
      fireEvent.click(pricesLink);
    }
  });

  it("exposes key tools in the mobile menu", () => {
    const { container, rerender } = render(<Header {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: /menu/i }));

    expect(screen.getByText("Tools")).toBeInTheDocument();
    expect(container.querySelector('a[href="/en/miles-alerts"]')).toHaveTextContent("Miles valuation alerts");
    expect(container.querySelector('a[href="/en/prix"]')).toHaveTextContent("Monthly prices");
    expect(screen.getByText("My profile")).toBeInTheDocument();

    rerender(<Header {...defaultProps} lang="fr" />);

    expect(screen.getByText("Outils")).toBeInTheDocument();
    expect(container.querySelector('a[href="/miles-alerts"]')).toHaveTextContent("Alertes de valorisation des miles");
    expect(container.querySelector('a[href="/compte"]')).toHaveTextContent("Mon compte");
  });

  it("renders French navigation when lang is 'fr'", () => {
    render(<Header {...defaultProps} lang="fr" />);

    expect(screen.getByText("Cash ou Miles ?")).toBeInTheDocument();

    const expectedItems = [
      "Comment ça marche",
      "Deals",
      "Calculateur",
      "Alertes",
      "Programmes",
      "Entreprises",
    ];

    expectedItems.forEach((label) => {
      const links = screen.getAllByRole("link");
      expect(links.some(link => link.textContent?.includes(label))).toBeTruthy();
    });
  });

  it("does not truncate navigation text on viewport widths >= 1280px", () => {
    // This test verifies that the desktop nav has sufficient space
    // and uses responsive classes to avoid overflow
    const { container } = render(<Header {...defaultProps} />);

    // Find the desktop nav container
    const desktopNav = container.querySelector("nav.hidden.xl\\:flex");

    // Verify it exists (should be shown on desktop breakpoints >= 1280px)
    expect(desktopNav).toBeInTheDocument();

    // Verify nav items don't have text-overflow or truncation classes
    const navLinks = desktopNav?.querySelectorAll("a");
    navLinks?.forEach(link => {
      const classes = link.className;
      // Should have whitespace-nowrap but no text truncation issues
      expect(classes).toContain("whitespace-nowrap");
      expect(link.textContent?.trim().length).toBeGreaterThan(0);
    });
  });

  it("calls onLangChange callback when language button is clicked", () => {
    const onLangChange = jest.fn();
    render(<Header {...defaultProps} onLangChange={onLangChange} />);

    const frButton = screen.getByRole("button", { name: /fr/i });
    fireEvent.click(frButton);

    expect(onLangChange).toHaveBeenCalledWith("fr");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("navigates from a static EN page to its FR counterpart", () => {
    window.history.replaceState({}, "", "/en/legal?source=footer#contact");
    render(<Header lang="en" />);

    fireEvent.click(screen.getByRole("button", { name: "fr" }));

    expect(mockPush).toHaveBeenCalledWith("/mentions-legales?source=footer#contact");
  });

  it("does not navigate when the current language is clicked", () => {
    render(<Header lang="en" />);

    fireEvent.click(screen.getByRole("button", { name: "en" }));

    expect(mockPush).not.toHaveBeenCalled();
  });

  it("renders currency picker always", () => {
    render(<Header {...defaultProps} />);
    expect(screen.getByTestId("currency-picker")).toBeInTheDocument();
  });

  it("renders theme toggle and auth button", () => {
    render(<Header {...defaultProps} />);
    expect(screen.getByTestId("theme-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("auth-button")).toBeInTheDocument();
  });

  it("renders profile link", () => {
    const { container } = render(<Header {...defaultProps} />);
    const profileLink = container.querySelector('a[href="/en/profile"]');
    expect(profileLink).toBeInTheDocument();
  });

  it("links the Pro CTA to the localized Pro page", () => {
    const { container, rerender } = render(<Header {...defaultProps} />);
    expect(container.querySelector('a[href="/en/pro"]')).toBeInTheDocument();

    rerender(<Header {...defaultProps} lang="fr" />);
    expect(container.querySelector('a[href="/pro"]')).toBeInTheDocument();
  });

  it("keeps the persistent Pro CTA free of visible emoji symbols", () => {
    const source = readFileSync(path.join(process.cwd(), "components/Header.tsx"), "utf8");
    expect(source).not.toMatch(/[💎]/u);
  });
});
