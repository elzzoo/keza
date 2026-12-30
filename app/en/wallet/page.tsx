import type { Metadata } from "next";
import { PortefeuilleClient } from "@/app/portefeuille/PortefeuilleClient";

export const metadata: Metadata = {
  title: "My Miles Portfolio | Xalifly",
  description: "Track your miles balances and see where they can take you",
};

export default function WalletPage() {
  return <PortefeuilleClient initialLang="en" />;
}
