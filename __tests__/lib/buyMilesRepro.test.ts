import { TRANSFER_BONUSES } from "@/data/transferBonuses";
import { calculateAcquisitionCost } from "@/lib/milesAcquisition";
import { buildOption, synthesizeAcquisitionOptions, synthesizeTransferOptions } from "@/lib/optionBuilder";

const program = "LifeMiles";
const awardMiles = 110_000;
const taxes = 100;
const cashFare = 1_620;
const amexRatio = 1.1;
const amexPoints = Math.ceil(awardMiles / amexRatio);
const amexTotal = (amexPoints * 2) / 100 + taxes;
const brexTotal = (Math.ceil(awardMiles / 1) * 1.5) / 100 + taxes;
const directPurchaseTotal = (awardMiles / 1_000) * 15 + taxes;
const cheapestTotal = Math.min(amexTotal, brexTotal, directPurchaseTotal);

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date("2026-12-10T12:00:00Z"));
});

afterEach(() => {
  jest.useRealTimers();
});

test("prices the Amex transfer and cheapest LifeMiles acquisition for the full award", () => {
  const acquisition = calculateAcquisitionCost(program, awardMiles, "US");
  const amex = acquisition.paths.find((path) => path.source === "Amex Membership Rewards");

  expect(amex).toMatchObject({
    method: "bank_transfer",
    transferRatio: amexRatio,
    pointsNeeded: amexPoints,
    costUsd: amexTotal - taxes,
  });
  expect(amexTotal).toBe(2_100);
  expect(acquisition.cheapest?.costUsd).toBe(cheapestTotal - taxes);
  expect(cheapestTotal).toBe(1_750);
});

test("suppresses an acquisition costing more than the cash fare after an Amex transfer bonus", () => {
  const effectivePrices = new Map<string, number>();
  const award = buildOption(
    "ALLIANCE", program, undefined, "United Airlines", awardMiles, "REAL", taxes, cashFare, effectivePrices,
  );
  const [transfer] = synthesizeTransferOptions(
    [award],
    TRANSFER_BONUSES.filter((bonus) => bonus.from === "Amex MR" && bonus.to === program),
    {
      from: "CDG",
      to: "JFK",
      totalPrice: cashFare,
      airlines: ["United Airlines"],
      cabin: "business",
      tripType: "roundtrip",
      passengers: 1,
    },
    effectivePrices,
  );
  expect(transfer).toMatchObject({ milesRequired: amexPoints, promoBonusPct: 10 });

  // Use the award taxes from the reported scenario.
  const options = synthesizeAcquisitionOptions([award, { ...transfer, taxes }], cashFare, effectivePrices, "US");

  expect(cheapestTotal).toBeGreaterThan(cashFare);
  expect(options.map((option) => option.totalMilesCost)).toEqual([]);
});

it("synthesizes bank transfers as source points, without purchase wording", () => {
  const program = "Flying Blue";
  const effectivePrices = new Map<string, number>();
  const option = buildOption("DIRECT", program, undefined, "Air France", 60_000, "REAL", 100, 3000, effectivePrices);
  const [transfer, purchase] = synthesizeAcquisitionOptions([option], 3000, effectivePrices);
  expect(purchase).toMatchObject({ acquisitionMethod: "direct_purchase", totalMilesCost: 1900 });
  expect(transfer).toMatchObject({ type: "TRANSFER", via: "Citi ThankYou", milesRequired: 60_000, transferRatio: 1 });
});
