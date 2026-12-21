/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { SavingsCalculators } from "@/app/astuces/SavingsCalculators";

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("SavingsCalculators", () => {
  it("shows the detour saving only once every field is filled, accepting a decimal comma", () => {
    render(<SavingsCalculators lang="fr" />);
    type("Prix depuis votre aéroport", "700");
    type("Prix depuis l’autre aéroport", "500,50");
    type("Trajet pour vous y rendre (aller et retour)", "60");
    type("Nuit sur place (0 si inutile)", "0");
    expect(screen.queryByText(/Le détour/)).toBeNull();
    type("Bagages en plus sur ce billet", "40");
    expect(screen.getByText("Le détour fait économiser 99,5.")).toBeTruthy();
  });

  it("rejects a negative amount", () => {
    render(<SavingsCalculators lang="en" />);
    type("Basic fare price", "400");
    type("Flexible fare price", "-1");
    type("Change fee on the basic fare", "150");
    expect(screen.queryByText(/flexible fare pays off/)).toBeNull();
  });

  it.each([
    ["en", "Basic fare price", "Flexible fare price", "Change fee on the basic fare", ["1,000", "1 150", "300"], /more than a 50% chance/],
    ["fr", "Prix du billet de base", "Prix du billet flexible", "Frais de modification du billet de base", ["1 000", "1 150,0", "300"], /plus de 50 % de chances/],
  ] as const)("reads thousands separators (%s)", (lang, basic, flex, fee, values, expected) => {
    render(<SavingsCalculators lang={lang} />);
    type(basic, values[0]);
    type(flex, values[1]);
    type(fee, values[2]);
    expect(screen.getByText(expected)).toBeTruthy();
  });

  it("gives the flexible-fare threshold", () => {
    render(<SavingsCalculators lang="en" />);
    type("Basic fare price", "400");
    type("Flexible fare price", "460");
    type("Change fee on the basic fare", "150");
    expect(screen.getByText("The flexible fare pays off if you have more than a 40% chance of changing.")).toBeTruthy();
  });
});
