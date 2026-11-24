/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AffiliateRevenueSection } from "@/app/admin/components/AffiliateRevenueSection";

describe("AffiliateRevenueSection", () => {
  it("separates clicks from unavailable verified sales", () => {
    render(
      <AffiliateRevenueSection
        clicksToday={5}
        clicksTotal={120}
      />,
    );

    expect(screen.getByText("Clics affiliés et ventes confirmées")).toBeInTheDocument();
    expect(screen.getByText("Clics aujourd'hui")).toBeInTheDocument();
    expect(screen.getByText("Clics total")).toBeInTheDocument();
    expect(screen.getByText("Ventes confirmées")).toBeInTheDocument();
    expect(screen.getByText("Revenu confirmé")).toBeInTheDocument();
    expect(screen.getAllByText("N/D")).toHaveLength(2);
  });
});
