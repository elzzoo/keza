import { Metadata } from "next";
import { notFound } from "next/navigation";
import { airportsMap } from "@/data/airports";
import { fetchCalendarPrices } from "@/lib/engine";
import { RoutePageClient } from "@/app/flights/[route]/RoutePageClient";
import { SITE_URL } from "@/lib/siteConfig";
import { POPULAR_ROUTES } from "@/data/popularRoutes";

// Same revalidation as FR pages
export const revalidate = 21600;
export const dynamicParams = true;

interface Props {
  params: Promise<{ route: string }>;
}

function parseRoute(route: string): { from: string; to: string } | null {
  const match = route.match(/^([A-Z]{3})-([A-Z]{3})$/i);
  if (!match) return null;
  const from = match[1].toUpperCase();
  const to = match[2].toUpperCase();
  if (from === to) return null;
  return { from, to };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { route } = await params;
  const parsed = parseRoute(route);
  if (!parsed) return { title: "Route not found — Xalifly" };

  const fromAirport = airportsMap[parsed.from];
  const toAirport = airportsMap[parsed.to];
  const fromCity = fromAirport?.cityEn ?? parsed.from;
  const toCity = toAirport?.cityEn ?? parsed.to;

  const title = `Flights ${fromCity} to ${toCity} — Cash or Miles? | Xalifly`;
  const description = `Compare cash price vs miles cost for ${fromCity} (${parsed.from}) to ${toCity} (${parsed.to}). Find the cheapest way to book. Updated daily.`;

  return {
    title,
    description,
    openGraph: { title, description, type: "website", locale: "en_US", url: `${SITE_URL}/en/flights/${route.toUpperCase()}` },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    alternates: {
      canonical: `${SITE_URL}/en/flights/${route.toUpperCase()}`,
      languages: {
        'fr': `${SITE_URL}/flights/${route.toUpperCase()}`,
        'en': `${SITE_URL}/en/flights/${route.toUpperCase()}`,
        'x-default': `${SITE_URL}/flights/${route.toUpperCase()}`,
      },
    },
  };
}

export default async function EnRoutePage({ params }: Props) {
  const { route } = await params;
  const parsed = parseRoute(route);
  if (!parsed) notFound();

  const fromAirport = airportsMap[parsed.from];
  const toAirport = airportsMap[parsed.to];

  const fromCity = fromAirport?.cityEn ?? parsed.from;
  const fromCityFr = fromAirport?.city ?? parsed.from;
  const toCity = toAirport?.cityEn ?? parsed.to;
  const toCityFr = toAirport?.city ?? parsed.to;
  const fromFlag = fromAirport?.flag ?? "";
  const toFlag = toAirport?.flag ?? "";

  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextMonth = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, "0")}-01`;

  const [pricesThisMonth, pricesNextMonth] = await Promise.all([
    fetchCalendarPrices(parsed.from, parsed.to, thisMonth).catch(() => []),
    fetchCalendarPrices(parsed.from, parsed.to, nextMonth).catch(() => []),
  ]);

  const allPrices = [...pricesThisMonth, ...pricesNextMonth];
  const cheapest = allPrices.length > 0
    ? allPrices.reduce((min, d) => d.price < min.price ? d : min)
    : null;

  const relatedRoutes = POPULAR_ROUTES
    .filter(r => r !== route.toUpperCase())
    .filter(r => r.startsWith(parsed.from) || r.endsWith(parsed.to))
    .slice(0, 6);

  if (relatedRoutes.length < 4) {
    for (const r of POPULAR_ROUTES) {
      if (relatedRoutes.length >= 6) break;
      if (!relatedRoutes.includes(r) && r !== route.toUpperCase()) relatedRoutes.push(r);
    }
  }

  let routeMeta = undefined;
  try {
    const { getRouteMeta } = await import("@/data/routeMeta");
    routeMeta = getRouteMeta(parsed.from, parsed.to);
  } catch { /* no routeMeta */ }

  // ── JSON-LD ──────────────────────────────────────────────────────────────
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Xalifly", item: `${SITE_URL}/en` },
      { "@type": "ListItem", position: 2, name: "Flights", item: `${SITE_URL}/en/vol` },
      {
        "@type": "ListItem",
        position: 3,
        name: `${fromCity} → ${toCity}`,
        item: `${SITE_URL}/en/flights/${route.toUpperCase()}`,
      },
    ],
  };

  const faqItems = [
    {
      "@type": "Question",
      name: `Should I use miles or cash for ${fromCity} to ${toCity}?`,
      acceptedAnswer: {
        "@type": "Answer",
        text: `It depends on the program and dates. Xalifly compares all options — cash price, miles redemption${routeMeta ? ` (top programs: ${routeMeta.bestPrograms.join(", ")})` : ""}, and bank point transfers — to find the cheapest way to book ${fromCity} to ${toCity}.`,
      },
    },
    {
      "@type": "Question",
      name: `What is the cheapest time to fly ${fromCity} to ${toCity}?`,
      acceptedAnswer: {
        "@type": "Answer",
        text: routeMeta
          ? routeMeta.seasonTip.en
          : cheapest
          ? `Based on current data, prices start from US$${cheapest.price} around ${cheapest.date}. Use Xalifly's price calendar to find the best dates.`
          : `Prices vary by season. Use Xalifly's price calendar to compare daily prices and find the cheapest dates.`,
      },
    },
    {
      "@type": "Question",
      name: `How many miles do I need for ${fromCity} to ${toCity}?`,
      acceptedAnswer: {
        "@type": "Answer",
        text: routeMeta
          ? `Economy class typically requires around ${routeMeta.milesToEconomy.toLocaleString("en-US")} miles, and business class around ${routeMeta.milesToBusiness.toLocaleString("en-US")} miles. Programs worth comparing for this route include ${routeMeta.bestPrograms.join(", ")}. Confirm award-seat availability and the exact mileage with the program.`
          : `Mileage requirements vary by program, date and seat availability. Xalifly compares indicative estimates but does not verify award-seat availability in real time. Confirm the exact cost with the program before booking.`,
      },
    },
    {
      "@type": "Question",
      name: `Is there a nonstop flight from ${fromCity} to ${toCity}?`,
      acceptedAnswer: {
        "@type": "Answer",
        text: routeMeta
          ? routeMeta.isNonstop
            ? `Yes, nonstop flights are available between ${fromCity} and ${toCity} with ${routeMeta.airlines.join(", ")}.`
            : `There are no direct nonstop flights on this route. Most connections go through ${routeMeta.hub ?? "a major hub"}. Airlines operating this route include ${routeMeta.airlines.join(", ")}.`
          : `Check Xalifly's search for current flight options and availability between ${fromCity} and ${toCity}.`,
      },
    },
  ];

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <RoutePageClient
        from={parsed.from}
        to={parsed.to}
        fromCity={fromCity}
        fromCityFr={fromCityFr}
        toCity={toCity}
        toCityFr={toCityFr}
        fromFlag={fromFlag}
        toFlag={toFlag}
        cheapestPrice={cheapest?.price ?? null}
        cheapestDate={cheapest?.date ?? null}
        priceCount={allPrices.length}
        relatedRoutes={relatedRoutes}
        routeMeta={routeMeta}
        defaultLang="en"
      />
    </>
  );
}
