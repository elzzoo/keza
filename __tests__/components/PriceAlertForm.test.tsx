import { fireEvent, render, screen } from "@testing-library/react";
import { PriceAlertForm } from "@/components/PriceAlertForm";
import { trackAlertCreated } from "@/lib/analytics";

jest.mock("@/lib/analytics", () => ({ trackAlertCreated: jest.fn() }));
jest.mock("@/components/UpgradeModal", () => ({ UpgradeModal: () => null }));

it.each([
  ["fr", "Créer l'alerte", "Vérifiez votre boîte mail pour activer l’alerte"],
  ["en", "Create alert", "Check your inbox to activate your alert"],
] as const)("shows a pending confirmation in %s for a 202", async (lang, button, pending) => {
  localStorage.clear();
  (global.fetch as jest.Mock).mockResolvedValueOnce({ status: 202, ok: true });
  render(<PriceAlertForm from="CDG" to="JFK" cabin="economy" currentPrice={500} lang={lang} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "user@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: button }));
  expect(await screen.findByText(pending)).toBeInTheDocument();
  expect(trackAlertCreated).not.toHaveBeenCalled();
  expect(screen.queryByText(/alerte créée|alert created/i)).not.toBeInTheDocument();
});
