import type { Metadata } from "next";
import { ConfirmPriceAlert } from "@/app/alertes/confirmer/ConfirmPriceAlert";

export const metadata: Metadata = {
  title: "Confirm your price alert | Xalifly",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function EnConfirmPriceAlertPage() {
  return <ConfirmPriceAlert lang="en" />;
}
