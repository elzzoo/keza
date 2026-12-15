/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { SpecialFaresExplorer } from "@/app/tarifs-speciaux/SpecialFaresExplorer";
import { SPECIAL_FARES } from "@/data/specialFares";

describe("SpecialFaresExplorer", () => {
  it("filters by age and student status and shows all fares when age is cleared", () => {
    render(<SpecialFaresExplorer lang="fr" />);

    const age = screen.getByRole("spinbutton", { name: "Votre âge" });
    const student = screen.getByRole("checkbox", { name: "Je suis étudiant(e)" });
    const youthFare = () => screen.queryByRole("heading", { name: "Tarif Jeune (carte Jeune)" });
    const studentFare = () => screen.queryByRole("heading", { name: "Tarif Étudiant" });

    expect(screen.getAllByRole("article")).toHaveLength(SPECIAL_FARES.length);

    fireEvent.change(age, { target: { value: "24" } });
    expect(youthFare()).toBeInTheDocument();
    expect(studentFare()).not.toBeInTheDocument();

    fireEvent.click(student);
    expect(studentFare()).toBeInTheDocument();

    fireEvent.change(age, { target: { value: "25" } });
    expect(youthFare()).not.toBeInTheDocument();
    expect(studentFare()).toBeInTheDocument();

    fireEvent.change(age, { target: { value: "" } });
    expect(screen.getAllByRole("article")).toHaveLength(SPECIAL_FARES.length);
  });

  it("announces when no fare matches", () => {
    render(<SpecialFaresExplorer lang="fr" />);
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "40" } });

    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent("Aucun tarif ne correspond à votre profil.");
  });

  it("shows the partial badge, official source link and French verification date", () => {
    render(<SpecialFaresExplorer lang="fr" />);
    const fare = within(screen.getByRole("article", { name: "Tarif Étudiant" }));

    expect(fare.getByText("À confirmer auprès de la compagnie")).toBeVisible();
    expect(fare.getByText("Pourcentage non confirmé")).toBeVisible();
    expect(fare.getByText("Vérifié le")).toHaveTextContent("Vérifié le 15 décembre 2026");

    const source = fare.getByRole("link", { name: "Source officielle" });
    expect(source).toHaveAttribute("href", "https://wwws.airfrance.fr/information/offres/tarifs-jeune-etudiant");
    expect(source).toHaveAttribute("target", "_blank");
    expect(source).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("localizes the English controls and fare details", () => {
    render(<SpecialFaresExplorer lang="en" />);

    expect(screen.getByRole("spinbutton", { name: "Your age" })).toBeVisible();
    expect(screen.getByRole("checkbox", { name: "I am a student" })).toBeVisible();

    const fare = within(screen.getByRole("article", { name: "Youth Fare (Youth Pass)" }));
    expect(fare.getByText("Confirmed on the airline’s website")).toBeVisible();
    expect(fare.getByText("One checked bag included")).toBeVisible();
    expect(fare.getByText("Economy cabin only, subject to availability.")).toBeVisible();
    expect(fare.getByRole("link", { name: "Official source" })).toBeVisible();
  });
});
