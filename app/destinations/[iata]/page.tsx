import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DESTINATIONS } from "@/data/destinations";
import { computeDealRatio, classifyDeal } from "@/lib/dealsEngine";
import { getMonthlyPrices, type DestinationPriceHistory } from "@/lib/priceHistory";
import { DestinationPageClient } from "./DestinationPageClient";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { logError } from "@/lib/logger";

interface Props {
  params: Promise<{ iata: string }>;
}

import { SITE_URL as BASE_URL } from "@/lib/siteConfig";

// ─── ISR Revalidation ───────────────────────────────────────────────────────
// Revalidate every 24 hours — destination data changes less often
export const revalidate = 86400;
// Allow rendering unknown routes on-demand (not in generateStaticParams)
export const dynamicParams = true;

export async function generateStaticParams() {
  return DESTINATIONS.map((d) => ({ iata: d.iata.toLowerCase() }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { iata } = await params;
  const dest = DESTINATIONS.find(
    (d) => d.iata.toLowerCase() === iata.toLowerCase()
  );
  if (!dest) notFound();

  const title = `Vols Dakar → ${dest.city} — Cash ou Miles ? | Xalifly`;
  const description = `Vols depuis Dakar (DSS) vers ${dest.city} (${dest.iata}). Xalifly calcule si vos miles valent plus que le prix cash — estimation instantanée + recherche live.`;
  const url = `${BASE_URL}/destinations/${dest.iata.toLowerCase()}`;
  const enUrl = `${BASE_URL}/en/destinations/${dest.iata.toLowerCase()}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      url,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    alternates: {
      canonical: url,
      languages: {
        fr: url,
        en: enUrl,
        "x-default": url,
      },
    },
  };
}

export default async function DestinationPage({ params }: Props) {
  const { iata } = await params;
  const dest = DESTINATIONS.find(
    (d) => d.iata.toLowerCase() === iata.toLowerCase()
  );
  if (!dest) notFound();

  const cpm = computeDealRatio(dest.cashEstimateUsd, dest.milesEstimate);
  const recommendation = classifyDeal(cpm);
  let history: DestinationPriceHistory;
  try {
    history = getMonthlyPrices(dest);
  } catch (err) {
    logError(`[/destinations/${dest.iata}] getMonthlyPrices failed:`, err);
    // Flat-price fallback so the page renders without crashing
    const MONTH_LABELS = ["Jan","Fév","Mar","Avr","Mai","Jun","Jul","Aoû","Sep","Oct","Nov","Déc"];
    history = {
      iata: dest.iata,
      monthlyPrices: MONTH_LABELS.map((label, i) => ({
        month: i, monthLabel: label,
        price: dest.cashEstimateUsd,
        cpm: computeDealRatio(dest.cashEstimateUsd, dest.milesEstimate),
        recommendation,
      })),
      bestMonths: [0],
      worstMonths: [6],
    };
  }
  const priceEur = Math.round(dest.cashEstimateUsd * 0.92);

  const schema = {
    "@context": "https://schema.org",
    "@type": "TravelAction",
    name: `Vol Dakar \u2192 ${dest.city} \u2014 Cash ou Miles ?`,
    description: `Comparer le prix cash (~${priceEur}\u20ac) versus ${dest.milesEstimate.toLocaleString("fr-FR")} miles pour un vol Dakar (DSS) \u2192 ${dest.city} (${dest.iata}).`,
    fromLocation: {
      "@type": "Airport",
      name: "A\u00e9roport International Blaise Diagne",
      iataCode: "DSS",
    },
    toLocation: {
      "@type": "Airport",
      name: dest.city,
      iataCode: dest.iata,
    },
    offers: {
      "@type": "Offer",
      price: priceEur,
      priceCurrency: "EUR",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
      <ErrorBoundary lang="fr">
        <DestinationPageClient
          dest={dest}
          cpm={cpm}
          recommendation={recommendation}
          history={history}
          initialLang="fr"
        />
      </ErrorBoundary>
    </>
  );
}
