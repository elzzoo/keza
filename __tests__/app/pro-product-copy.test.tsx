import { render, screen } from "@testing-library/react";
import { ProClient } from "@/app/pro/ProClient";
import { UpgradeModal } from "@/components/UpgradeModal";

jest.mock("next/navigation", () => ({ useRouter: jest.fn() }));
jest.mock("@/components/Header", () => ({ Header: () => null }));
jest.mock("@/components/Footer", () => ({ Footer: () => null }));

it.each([
  ["fr", "Abonnement payant", "9 $ US / mois", "30 jours"],
  ["en", "Paid subscription", "US$9 / month", "30 days"],
] as const)("describes the delivered Pro offer and paid checkout in %s", (lang, paid, price, history) => {
  const { rerender } = render(<ProClient lang={lang} />);
  expect(screen.getByText(new RegExp(paid, "i"))).toBeInTheDocument();
  expect(screen.getByRole("button", { name: new RegExp(price.replace("$", "\\$")) })).toBeInTheDocument();
  expect(screen.getAllByText(new RegExp(history)).length).toBeGreaterThan(0);
  expect(screen.queryByText(/multi.passager|multi.passenger|6 mois|6.month/i)).not.toBeInTheDocument();

  rerender(<UpgradeModal lang={lang} onClose={jest.fn()} />);
  expect(screen.getByText(new RegExp(paid, "i"))).toBeInTheDocument();
  expect(screen.queryByText(/multi.passager|multi.passenger|6 mois|6.month|early access|priorité/i)).not.toBeInTheDocument();
});
