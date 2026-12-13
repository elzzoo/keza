import type { Metadata } from "next";
import { MilesAlertsClient } from "@/app/miles-alerts/MilesAlertsClient";
import { SITE_URL } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Miles valuation alerts | Xalifly",
  description:
    "Get notified when a program’s reference value per mile reaches or falls below your threshold.",
  openGraph: {
    title: "Miles valuation alerts | Xalifly",
    description:
      "Get notified when a program’s reference value per mile reaches or falls below your threshold.",
    url: `${SITE_URL}/en/miles-alerts`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Miles valuation alerts | Xalifly",
    description:
      "Get notified when a program’s reference value per mile reaches or falls below your threshold.",
  },
  alternates: {
    canonical: `${SITE_URL}/en/miles-alerts`,
    languages: {
      fr: `${SITE_URL}/miles-alerts`,
      en: `${SITE_URL}/en/miles-alerts`,
      "x-default": `${SITE_URL}/miles-alerts`,
    },
  },
};

export default function EnMilesAlertsPage() {
  return <MilesAlertsClient initialLang="en" />;
}
