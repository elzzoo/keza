import type { Metadata } from "next";
import { ConfirmPriceAlert } from "./ConfirmPriceAlert";

export const metadata: Metadata = {
  title: "Confirmez votre alerte prix | Xalifly",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ConfirmPriceAlertPage() {
  return <ConfirmPriceAlert lang="fr" />;
}
