import { getCorridorGuarantees } from "@/lib/programEngine";

const has = (a: string[]) => getCorridorGuarantees("EUROPE", "EUROPE", a).some((g) => g.program === "Iberia Avios Plus");

describe("Iberia Avios guarantee on intra-Europe", () => {
  it("is not injected when the carriers are known and none is Oneworld", () => {
    expect(has(["Air France"])).toBe(false);
  });
  it("is injected on Oneworld metal or when carriers are unknown", () => {
    expect(has(["Iberia"])).toBe(true);
    expect(has([])).toBe(true);
  });
});
