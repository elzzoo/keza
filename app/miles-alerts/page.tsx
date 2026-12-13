import type { Metadata } from "next";
import { MilesAlertsClient } from "./MilesAlertsClient";
import { SITE_URL } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Alertes de valorisation des miles — Xalifly",
  description: "Recevez une notification quand la valeur de référence du mile atteint votre seuil ou passe en dessous.",
  alternates: {
    canonical: `${SITE_URL}/miles-alerts`,
    languages: {
      fr: `${SITE_URL}/miles-alerts`,
      en: `${SITE_URL}/en/miles-alerts`,
      "x-default": `${SITE_URL}/miles-alerts`,
    },
  },
};

export default function MilesAlertsPage() {
  return <MilesAlertsClient />;
}
