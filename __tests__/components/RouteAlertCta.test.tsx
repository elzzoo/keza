/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import fs from "node:fs";
import path from "node:path";
import { RouteAlertCta } from "@/components/RouteAlertCta";

global.fetch = jest.fn();

const mockUpgradeModal = jest.fn(({ lang }: { lang: "fr" | "en" }) => (
  <div data-testid="upgrade-modal">{lang}</div>
));

jest.mock("@/components/UpgradeModal", () => ({
  UpgradeModal: (props: { lang: "fr" | "en"; onClose: () => void; prefillEmail?: string }) =>
    mockUpgradeModal(props),
}));

describe("RouteAlertCta", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders English copy on English route pages", () => {
    render(<RouteAlertCta from="CDG" to="JFK" fromCity="Paris" toCity="New York" lang="en" />);

    expect(screen.getByText("Price alert — Paris → New York")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("your@email.com")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Target price")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create alert" })).toBeInTheDocument();
  });

  it("opens an English upgrade modal when the free limit is reached", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 429,
      json: async () => ({ code: "FREE_LIMIT_REACHED" }),
    });

    render(<RouteAlertCta from="CDG" to="JFK" fromCity="Paris" toCity="New York" lang="en" />);

    fireEvent.change(screen.getByPlaceholderText("your@email.com"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Target price"), {
      target: { value: "500" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create alert" }));

    await waitFor(() => {
      expect(screen.getByTestId("upgrade-modal")).toHaveTextContent("en");
    });
    expect(mockUpgradeModal).toHaveBeenCalledWith(
      expect.objectContaining({ lang: "en", prefillEmail: "user@example.com" })
    );
  });

  it("keeps route alert CTA free of emoji-led symbols", () => {
    const source = fs.readFileSync(path.join(process.cwd(), "components/RouteAlertCta.tsx"), "utf8");

    expect(source).not.toMatch(/[🔔✅]/u);
  });
});

it.each([
  ["fr", "vous@exemple.com", "Prix cible", "Créer l’alerte", "Vérifiez votre boîte mail pour activer l’alerte"],
  ["en", "your@email.com", "Target price", "Create alert", "Check your inbox to activate your alert"],
] as const)("shows a pending confirmation in %s for a 202", async (lang, emailLabel, priceLabel, button, pending) => {
  (global.fetch as jest.Mock).mockResolvedValueOnce({ status: 202, ok: true });
  render(<RouteAlertCta from="CDG" to="JFK" fromCity="Paris" toCity="New York" lang={lang} />);
  fireEvent.change(screen.getByPlaceholderText(emailLabel), { target: { value: "user@example.com" } });
  fireEvent.change(screen.getByPlaceholderText(priceLabel), { target: { value: "500" } });
  fireEvent.click(screen.getByRole("button", { name: button }));
  expect(await screen.findByText(pending)).toBeInTheDocument();
  expect(screen.queryByText(/alerte créée|alert created/i)).not.toBeInTheDocument();
});
