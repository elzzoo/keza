import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { SearchForm } from "@/components/SearchForm";

jest.mock("@/lib/contexts/onboardingContext", () => ({ useOnboarding: () => ({ state: { selectedPrograms: [], favoriteRoutes: [] } }) }));

it("associates the visible programs label and announces the highlighted option", () => {
  render(<SearchForm lang="fr" onResults={jest.fn()} onLoading={jest.fn()} />);
  const input = screen.getByRole("combobox", { name: /Programmes miles/ });
  fireEvent.focus(input);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  const option = within(screen.getByRole("listbox")).getByRole("option", { selected: true });
  expect(input).toHaveAttribute("aria-activedescendant", option.id);
  expect(option).toHaveAttribute("tabindex", "-1");
  fireEvent.blur(input);
  expect(input).toHaveAttribute("aria-expanded", "false");
});

it("shows a focus ring around both transparent native date inputs", () => {
  render(<SearchForm lang="fr" initialTripType="roundtrip" onResults={jest.fn()} onLoading={jest.fn()} />);
  for (const label of [/Date aller/, /Date retour/]) {
    expect(screen.getByLabelText(label).parentElement).toHaveClass("focus-within:ring-2");
  }
});
