// app/en/alertes/page.tsx
import type { Metadata } from "next";
import { AlertesClient } from "@/app/alertes/AlertesClient";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { SITE_URL } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Price Alerts — Track Flights | Xalifly",
  description:
    "Track flight prices. 3 active alerts are free and a Pro subscription includes unlimited alerts.",
  openGraph: {
    title: "Price Alerts — Track Flights | Xalifly",
    description:
      "Track flight prices. 3 active alerts are free and a Pro subscription includes unlimited alerts.",
    url: `${SITE_URL}/en/alertes`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Price Alerts — Track Flights | Xalifly",
    description:
      "Track flight prices. 3 active alerts are free and a Pro subscription includes unlimited alerts.",
  },
  alternates: {
    canonical: `${SITE_URL}/en/alertes`,
    languages: {
      fr: `${SITE_URL}/alertes`,
      en: `${SITE_URL}/en/alertes`,
      "x-default": `${SITE_URL}/alertes`,
    },
  },
};

export default function EnAlertesPage() {
  return (
    <ErrorBoundary lang="en">
      <AlertesClient initialLang="en" />
    </ErrorBoundary>
  );
}
