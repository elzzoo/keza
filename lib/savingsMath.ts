// Pure arithmetic on amounts typed by the traveller, all in the same currency.
// No price is fetched or assumed here.
const cents = (n: number) => Math.round(n * 100) / 100;

export function positioningNet(i: { direct: number; other: number; transport: number; night: number; bags: number }) {
  const total = cents(i.other + i.transport + i.night + i.bags);
  return { total, saving: cents(i.direct - total) };
}

export type FlexResult = { kind: "always" } | { kind: "never" } | { kind: "threshold"; percent: number };

// Assumes the flexible fare changes for free and any fare difference applies to both.
export function flexBreakEven(i: { basic: number; flex: number; changeFee: number }): FlexResult {
  const extra = i.flex - i.basic;
  if (extra <= 0) return { kind: "always" };
  if (extra >= i.changeFee) return { kind: "never" };
  return { kind: "threshold", percent: Math.round((extra / i.changeFee) * 100) };
}

export function payerComparison(i: { cardPrice: number; cardFeePct: number; localPrice: number; transferFee: number; marginPct: number }) {
  const card = cents(i.cardPrice * (1 + i.cardFeePct / 100));
  const transfer = cents(i.localPrice * (1 + i.marginPct / 100) + i.transferFee);
  const cheaper: "card" | "transfer" | "tie" = card === transfer ? "tie" : card < transfer ? "card" : "transfer";
  return { card, transfer, cheaper, difference: cents(Math.abs(card - transfer)) };
}
