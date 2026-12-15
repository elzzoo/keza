import { render, screen, within } from "@testing-library/react";
import { StatusFareHints } from "@/components/StatusFareHints";
import type { FlightResult } from "@/lib/engine/types";

function flight(airline: string, price: number): FlightResult {
  return { airlines: [airline], price } as FlightResult;
}

const fmt = (usd: number) => `${usd} $ US`;

describe("StatusFareHints", () => {
  it("renders nothing without a matching fare", () => {
    const { container } = render(<StatusFareHints results={[flight("Delta Air Lines", 500)]} lang="fr" fmt={fmt} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows localized ages, estimates, confidence badges and conditions in French", () => {
    const formatAmount = jest.fn(() => "138 €");
    render(<StatusFareHints results={[flight("Air France", 500)]} lang="fr" fmt={formatAmount} />);

    const section = within(screen.getByRole("region", {
      name: "Tarifs jeunes et étudiants possibles sur cette recherche",
    }));
    const [youth, student] = section.getAllByRole("listitem").map((row) => within(row));

    expect(youth.getByRole("heading", { name: "Air France · Tarif Jeune (carte Jeune)" })).toBeVisible();
    expect(youth.getByText("De 12 à 24 ans")).toBeVisible();
    expect(youth.getByText("Jusqu’à 30 %, soit environ 138 € sur le vol le moins cher de cette compagnie, hors taxes — estimation")).toBeVisible();
    expect(youth.getByText("Confirmé sur le site de la compagnie")).toBeVisible();
    expect(youth.getByRole("link", { name: "Voir les conditions" })).toHaveAttribute("href", "/tarifs-speciaux");

    expect(student.getByRole("heading", { name: "Air France · Tarif Étudiant" })).toBeVisible();
    expect(student.getByText("Réduction à confirmer auprès de la compagnie")).toBeVisible();
    expect(student.getByText("À confirmer auprès de la compagnie")).toBeVisible();
    expect(formatAmount).toHaveBeenCalledTimes(1);
    expect(formatAmount).toHaveBeenCalledWith(150);
    expect(section.getByText("Réservé aux profils éligibles (âge, statut étudiant). Conditions à vérifier chez la compagnie.")).toBeVisible();
  });

  it("localizes the fare name, missing age and conditions link in English", () => {
    render(<StatusFareHints results={[flight("Air France", 500), flight("Qatar Airways", 800)]} lang="en" fmt={fmt} />);

    const section = within(screen.getByRole("region", {
      name: "Youth and student fares that may apply to this search",
    }));
    expect(section.getByRole("heading", { name: "Air France · Youth Fare (Youth Pass)" })).toBeVisible();
    expect(section.getByText("Age not specified")).toBeVisible();
    expect(section.getByRole("link", {
      name: "See terms",
      description: "Air France · Youth Fare (Youth Pass)",
    })).toHaveAttribute("href", "/en/special-fares");
  });
});
