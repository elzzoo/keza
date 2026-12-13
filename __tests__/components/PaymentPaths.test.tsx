/**
 * @jest-environment jsdom
 */
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { PaymentPaths } from "@/components/PaymentPaths";
import type { FlightResult } from "@/lib/engine/types";

type MilesOption = FlightResult["milesOptions"][number];

const makeFlight = (overrides: Partial<FlightResult> = {}): FlightResult => ({
  from: "CDG",
  to: "JFK",
  price: 800,
  airlines: ["Air France"],
  stops: 0,
  tripType: "oneway",
  cabin: "economy",
  passengers: 1,
  cashCost: 800,
  milesCost: 0,
  savings: 0,
  recommendation: "USE_CASH",
  bestOption: null,
  milesOptions: [],
  explanation: "",
  displayMessage: "",
  disclaimer: "",
  cabinPriceEstimated: false,
  searchId: "search-001",
  optimization: { type: "CASH" },
  totalPrice: 800,
  source: "DUFFEL",
  priceConfidence: "HIGH",
  ...overrides,
});

const makeMilesOption = (
  type: MilesOption["type"],
  program: string,
  totalMilesCost: number,
): MilesOption => {
  const milesRequired = 20_000;
  const taxes = 50;
  const milesCost = totalMilesCost - taxes;

  return {
    type,
    program,
    operatingAirline: "Air France",
    milesRequired,
    taxes,
    valuePerMile: (milesCost / milesRequired) * 100,
    milesCost,
    totalMilesCost,
    savings: 800 - totalMilesCost,
    confidence: "LOW",
    explanation: "",
    isBestDeal: false,
    chartSource: "ESTIMATE",
  };
};

const fmt = (usd: number) => `$${usd}`;

describe("PaymentPaths", () => {
  it("renders nothing without sourced results", () => {
    const { container, rerender } = render(<PaymentPaths results={[]} lang="fr" fmt={fmt} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<PaymentPaths
      results={[makeFlight({ source: "SYNTHETIC", priceConfidence: "ESTIMATED" })]}
      lang="fr"
      fmt={fmt}
    />);
    expect(container).toBeEmptyDOMElement();

    rerender(<PaymentPaths
      results={[makeFlight({ source: undefined, priceConfidence: undefined })]}
      lang="fr"
      fmt={fmt}
    />);
    expect(container).toBeEmptyDOMElement();
  });

  it("asks users to verify an award seat before transferring or buying cheaper miles", () => {
    const results = [makeFlight({ milesOptions: [makeMilesOption("DIRECT", "Flying Blue", 600)] })];
    render(<PaymentPaths results={results} lang="fr" fmt={fmt} />);

    expect(screen.getByText("Vérifiez d'abord une place prime")).toBeInTheDocument();
    expect(screen.getByText(/vérifiez la disponibilité avant tout transfert ou achat de miles/)).toBeInTheDocument();
  });

  it("recommends paying cash when cash costs less than the miles option", () => {
    const results = [makeFlight({ milesOptions: [makeMilesOption("DIRECT", "Flying Blue", 950)] })];
    render(<PaymentPaths results={results} lang="fr" fmt={fmt} />);

    expect(screen.getByText("Payez en argent")).toBeInTheDocument();
  });

  it("shows payment paths in ascending total cost order", () => {
    const results = [makeFlight({
      milesOptions: [
        makeMilesOption("DIRECT", "Flying Blue", 950),
        makeMilesOption("TRANSFER", "Avios", 500),
        makeMilesOption("ALLIANCE", "SkyMiles", 650),
      ],
    })];
    render(<PaymentPaths results={results} lang="fr" fmt={fmt} />);

    const [paths] = screen.getAllByRole("list");
    const rows = within(paths).getAllByRole("listitem");
    // cash and the two cheapest miles paths are shown first, the rest is one tap away
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText("$500")).toBeInTheDocument();
    expect(within(rows[1]).getByText("$650")).toBeInTheDocument();
    expect(within(rows[2]).getByText("$800")).toBeInTheDocument();
    expect(screen.getByText(/Voir 1 autre moyen de payer/)).toBeInTheDocument();
    const hidden = screen.getAllByRole("listitem").find((li) => li.textContent?.includes("4. "));
    expect(hidden).toHaveTextContent("$950");
  });

  it("switches the verdict, warning and verification details to English", () => {
    const results = [makeFlight({ milesOptions: [makeMilesOption("DIRECT", "Flying Blue", 600)] })];
    const { rerender } = render(<PaymentPaths results={results} lang="fr" fmt={fmt} />);
    expect(screen.getByText("Vérifiez d'abord une place prime")).toBeInTheDocument();

    rerender(<PaymentPaths results={results} lang="en" fmt={fmt} />);

    expect(screen.getByRole("region", { name: "Every way to pay for this trip" })).toBeInTheDocument();
    expect(screen.getByText("Check for an award seat first")).toBeInTheDocument();
    expect(screen.getByText(/don't transfer or buy miles/)).toBeInTheDocument();
    expect(screen.getByText("Still to verify")).toBeInTheDocument();

    const [, checklist] = screen.getAllByRole("list");
    expect(within(checklist).getByText(/estimated|estimate/i)).toBeInTheDocument();
    expect(within(checklist).getByText(/award seat/i)).toBeInTheDocument();
  });

  it("takes bag extras in the display currency (XOF) and adds them to the cash path in USD", () => {
    render(
      <PaymentPaths
        results={[makeFlight()]}
        lang="fr"
        fmt={(usd) => `USD ${usd}`}
        unit={{ code: "XOF", toUsd: (v) => v / 600 }}
      />,
    );
    const input = screen.getByLabelText(/Bagages et frais.*XOF/);
    fireEvent.change(input, { target: { value: "60000" } });
    expect(screen.getByText("USD 900")).toBeInTheDocument(); // 800 + 60000/600
  });
});

describe("PaymentPaths reference date", () => {
  it("shows the date of the mile values used by the listed programs", () => {
    render(<PaymentPaths results={[makeFlight({ milesOptions: [makeMilesOption("DIRECT", "Flying Blue", 600)] })]} lang="fr" fmt={(u) => `$${u}`} />);
    expect(screen.getByText(/datées du 2026-12-01/)).toBeInTheDocument();
  });
});

describe("PaymentPaths bought miles", () => {
  it("says the purchase price is unsourced and marks it unknown", () => {
    const bought = { ...makeMilesOption("TRANSFER", "Flying Blue", 600), via: "Achat Flying Blue" };
    render(<PaymentPaths results={[makeFlight({ milesOptions: [bought] })]} lang="fr" fmt={(u) => `$${u}`} />);
    expect(screen.getByText(/non sourcé ni daté/)).toBeInTheDocument();
    expect(screen.getByText("Inconnu")).toBeInTheDocument();
  });
});

it("does not offer to record a sighting without identifiable flight segments", () => {
  const results = [makeFlight({ milesOptions: [makeMilesOption("DIRECT", "Flying Blue", 600)] })];
  render(<PaymentPaths results={results} lang="fr" fmt={fmt} />);
  expect(screen.queryByRole("button", { name: "J'ai vu une place" })).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Vérifiez d'abord une place prime");
});

it("keeps a sighting for the winning itinerary only, including both legs, cabin and passengers", () => {
  window.localStorage.clear();
  const outbound = { from: "CDG", to: "JFK", flightNumber: "AF006", departure: "2027-01-15T12:00:00" };
  const inbound = { from: "JFK", to: "CDG", flightNumber: "AF007", departure: "2027-01-20T21:00:00" };
  const award = makeFlight({
    cashCost: 900, passengers: 2, tripType: "roundtrip", returnAirlines: ["Air France"],
    milesOptions: [makeMilesOption("DIRECT", "Flying Blue", 600)],
    outboundSegments: [outbound], returnSegments: [inbound],
  });
  const cheapestCash = makeFlight({ cashCost: 800 });
  const { rerender } = render(<PaymentPaths results={[cheapestCash, award]} lang="fr" fmt={fmt} />);
  expect(screen.getByText(/AF007/)).toBeInTheDocument();
  expect(screen.getByLabelText("Nombre de places")).toHaveValue(2);
  fireEvent.click(screen.getByRole("button", { name: "J'ai vu une place" }));
  expect(screen.getByRole("status")).toHaveTextContent("Place signalée");
  for (const change of [
    { outboundSegments: [{ ...outbound, flightNumber: "AF008" }] },
    { returnSegments: [{ ...inbound, flightNumber: "AF009" }] },
    { cabin: "business" as const },
    { passengers: 3 },
  ]) {
    rerender(<PaymentPaths results={[cheapestCash, { ...award, ...change }]} lang="fr" fmt={fmt} />);
    expect(screen.getByRole("status")).toHaveTextContent("Vérifiez d'abord");
  }
  rerender(<PaymentPaths results={[cheapestCash, { ...award }]} lang="fr" fmt={fmt} />);
  expect(screen.getByRole("status")).toHaveTextContent("Place signalée");
  window.localStorage.clear();
});
