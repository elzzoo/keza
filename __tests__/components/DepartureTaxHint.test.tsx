import { render, screen, within } from "@testing-library/react";
import { DepartureTaxHint } from "@/components/DepartureTaxHint";
import { getDepartureTax } from "@/data/departureTaxes";

describe("DepartureTaxHint", () => {
  it("renders nothing for a route below its threshold", () => {
    const { container } = render(<DepartureTaxHint from="LHR" to="CDG" lang="fr" />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows the French estimate with its qualification, press source and date", () => {
    render(<DepartureTaxHint from="CDG" to="JFK" lang="fr" />);

    const region = screen.getByRole("region", { name: "Taxe publique de départ" });
    const section = within(region);
    expect(region).toHaveTextContent("Taxe publique de départ : environ 40 € (montant à confirmer) au départ de France, classe économique, déjà comprise dans le prix affiché.");
    expect(section.queryByText(/À titre de comparaison/)).not.toBeInTheDocument();
    expect(section.getByText("Ces montants sont indicatifs ; le prix du billet reste celui affiché par la compagnie.")).toBeVisible();
    const link = section.getByRole("link", { name: "Source (presse), à confirmer" });
    expect(link).toHaveAttribute("href", getDepartureTax("FR")?.sourceUrl);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(section.getByText(/Vérifié le/)).toHaveTextContent("Vérifié le 16 décembre 2026");
    expect(section.getByText("16 décembre 2026")).toHaveAttribute("datetime", "2026-12-16");
  });

  it("localizes the official estimate and marks only the partial comparison in English", () => {
    render(<DepartureTaxHint from="LHR" to="HND" lang="en" />);

    const region = screen.getByRole("region", { name: "Public departure tax" });
    const section = within(region);
    expect(region).toHaveTextContent("Public departure tax: about £106 for departures from the United Kingdom, in economy class, already included in the displayed price.");
    expect(section.getByText("For comparison, the equivalent tax is about €59.43 for departures from Germany.")).toBeVisible();
    expect(section.getByText("For comparison, the equivalent tax is about €40 (amount to be confirmed) for departures from France.")).toBeVisible();
    expect(section.getByRole("link", { name: "Official source" })).toHaveAttribute("href", getDepartureTax("GB")?.sourceUrl);
    expect(section.getByText(/Verified on/)).toHaveTextContent("Verified on 16 December 2026");
    expect(section.getByText("These amounts are indicative. The ticket price is the price displayed by the airline.")).toBeVisible();
  });
});
