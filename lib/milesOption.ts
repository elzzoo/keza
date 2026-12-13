import type { MilesOption } from "./costEngine";

export function isMilesPurchase(option: MilesOption): boolean {
  if (option.acquisitionMethod) return option.acquisitionMethod === "direct_purchase";
  // Compatibility with legacy purchases that used a display label as their type.
  return option.type === "TRANSFER" && !!option.via?.startsWith("Achat ") && option.transferRatio === undefined;
}
