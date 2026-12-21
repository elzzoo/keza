import type { MetadataRoute } from "next";
import { DESTINATIONS } from "@/data/destinations";
import { SITE_URL as BASE_URL } from "@/lib/siteConfig";
import { POPULAR_ROUTES } from "@/data/popularRoutes";
import { PROGRAMS } from "@/data/programs";


export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const pages: MetadataRoute.Sitemap = [
    // ── FR root ──────────────────────────────────────────────────────────────
    {
      url: BASE_URL,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
      alternates: { languages: { fr: BASE_URL, en: `${BASE_URL}/en` } },
    },
    // ── EN root ──────────────────────────────────────────────────────────────
    {
      url: `${BASE_URL}/en`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.95,
      alternates: { languages: { fr: BASE_URL, en: `${BASE_URL}/en` } },
    },
    // ── Business and compliance pages ────────────────────────────────────────
    {
      url: `${BASE_URL}/entreprises`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
      alternates: { languages: { fr: `${BASE_URL}/entreprises`, en: `${BASE_URL}/en/entreprises` } },
    },
    {
      url: `${BASE_URL}/en/entreprises`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
      alternates: { languages: { fr: `${BASE_URL}/entreprises`, en: `${BASE_URL}/en/entreprises` } },
    },
    {
      url: `${BASE_URL}/mentions-legales`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
      alternates: { languages: { fr: `${BASE_URL}/mentions-legales`, en: `${BASE_URL}/en/legal` } },
    },
    {
      url: `${BASE_URL}/en/legal`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
      alternates: { languages: { fr: `${BASE_URL}/mentions-legales`, en: `${BASE_URL}/en/legal` } },
    },
    {
      url: `${BASE_URL}/confidentialite`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
      alternates: { languages: { fr: `${BASE_URL}/confidentialite`, en: `${BASE_URL}/en/privacy` } },
    },
    {
      url: `${BASE_URL}/en/privacy`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
      alternates: { languages: { fr: `${BASE_URL}/confidentialite`, en: `${BASE_URL}/en/privacy` } },
    },
    {
      url: `${BASE_URL}/pro`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.8,
      alternates: { languages: { fr: `${BASE_URL}/pro`, en: `${BASE_URL}/en/pro` } },
    },
    {
      url: `${BASE_URL}/en/pro`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.75,
      alternates: { languages: { fr: `${BASE_URL}/pro`, en: `${BASE_URL}/en/pro` } },
    },
    // ── Bilingual static pages ────────────────────────────────────────────────
    {
      url: `${BASE_URL}/deals`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.9,
      alternates: { languages: { fr: `${BASE_URL}/deals`, en: `${BASE_URL}/en/deals` } },
    },
    {
      url: `${BASE_URL}/en/deals`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.85,
      alternates: { languages: { fr: `${BASE_URL}/deals`, en: `${BASE_URL}/en/deals` } },
    },
    {
      url: `${BASE_URL}/programmes`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: { languages: { fr: `${BASE_URL}/programmes`, en: `${BASE_URL}/en/programmes` } },
    },
    {
      url: `${BASE_URL}/en/programmes`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.85,
      alternates: { languages: { fr: `${BASE_URL}/programmes`, en: `${BASE_URL}/en/programmes` } },
    },
    {
      url: `${BASE_URL}/tarifs-speciaux`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: { languages: { fr: `${BASE_URL}/tarifs-speciaux`, en: `${BASE_URL}/en/special-fares` } },
    },
    {
      url: `${BASE_URL}/en/special-fares`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
      alternates: { languages: { fr: `${BASE_URL}/tarifs-speciaux`, en: `${BASE_URL}/en/special-fares` } },
    },
    {
      url: `${BASE_URL}/astuces`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: { languages: { fr: `${BASE_URL}/astuces`, en: `${BASE_URL}/en/savings-tools` } },
    },
    {
      url: `${BASE_URL}/en/savings-tools`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
      alternates: { languages: { fr: `${BASE_URL}/astuces`, en: `${BASE_URL}/en/savings-tools` } },
    },
    {
      url: `${BASE_URL}/carte`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: { languages: { fr: `${BASE_URL}/carte`, en: `${BASE_URL}/en/carte` } },
    },
    {
      url: `${BASE_URL}/en/carte`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.75,
      alternates: { languages: { fr: `${BASE_URL}/carte`, en: `${BASE_URL}/en/carte` } },
    },
    {
      url: `${BASE_URL}/calculateur`,
      lastModified: now,
      priority: 0.8,
      alternates: { languages: { fr: `${BASE_URL}/calculateur`, en: `${BASE_URL}/en/calculateur` } },
    },
    {
      url: `${BASE_URL}/en/calculateur`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.75,
      alternates: { languages: { fr: `${BASE_URL}/calculateur`, en: `${BASE_URL}/en/calculateur` } },
    },
    {
      url: `${BASE_URL}/prix`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
      alternates: { languages: { fr: `${BASE_URL}/prix`, en: `${BASE_URL}/en/prix` } },
    },
    {
      url: `${BASE_URL}/en/prix`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.65,
      alternates: { languages: { fr: `${BASE_URL}/prix`, en: `${BASE_URL}/en/prix` } },
    },
    {
      url: `${BASE_URL}/alertes`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
      alternates: { languages: { fr: `${BASE_URL}/alertes`, en: `${BASE_URL}/en/alertes` } },
    },
    {
      url: `${BASE_URL}/en/alertes`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.55,
      alternates: { languages: { fr: `${BASE_URL}/alertes`, en: `${BASE_URL}/en/alertes` } },
    },
    {
      url: `${BASE_URL}/miles-alerts`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
      alternates: { languages: { fr: `${BASE_URL}/miles-alerts`, en: `${BASE_URL}/en/miles-alerts` } },
    },
    {
      url: `${BASE_URL}/en/miles-alerts`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.65,
      alternates: { languages: { fr: `${BASE_URL}/miles-alerts`, en: `${BASE_URL}/en/miles-alerts` } },
    },
    {
      url: `${BASE_URL}/comparer`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
      alternates: { languages: { fr: `${BASE_URL}/comparer`, en: `${BASE_URL}/en/comparer` } },
    },
    {
      url: `${BASE_URL}/en/comparer`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.55,
      alternates: { languages: { fr: `${BASE_URL}/comparer`, en: `${BASE_URL}/en/comparer` } },
    },
  ];

  // Route pages (FR + EN with hreflang alternates)
  for (const route of POPULAR_ROUTES) {
    const frUrl = `${BASE_URL}/flights/${route}`;
    const enUrl = `${BASE_URL}/en/flights/${route}`;
    const alts = { languages: { fr: frUrl, en: enUrl } };
    pages.push({
      url: frUrl,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
      alternates: alts,
    });
    pages.push({
      url: enUrl,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.75,
      alternates: alts,
    });
  }

  // Program detail pages
  for (const program of PROGRAMS) {
    const frUrl = `${BASE_URL}/programmes/${program.id}`;
    const enUrl = `${BASE_URL}/en/programmes/${program.id}`;
    const alts = { languages: { fr: frUrl, en: enUrl } };
    pages.push({
      url: frUrl,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
      alternates: alts,
    });
    pages.push({
      url: enUrl,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.65,
      alternates: alts,
    });
  }

  // ── /vol index (FR + EN) ─────────────────────────────────────────────────
  // Only the index/listing page is submitted here. The per-route /vol/[route]
  // pages are NOT listed: they now declare /flights/{ROUTE} as their
  // canonical (see app/vol/[route]/page.tsx) since that page covers the same
  // corridor content plus live pricing for every IATA pair, not just the
  // ones with ROUTE_META entries. Sitemaps should only list canonical URLs —
  // every route below is already covered via the /flights POPULAR_ROUTES
  // loop above (verified: all ROUTE_META keys are a subset of POPULAR_ROUTES).
  pages.push(
    {
      url: `${BASE_URL}/vol`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.85,
      alternates: { languages: { fr: `${BASE_URL}/vol`, en: `${BASE_URL}/en/vol` } },
    },
    {
      url: `${BASE_URL}/en/vol`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.80,
      alternates: { languages: { fr: `${BASE_URL}/vol`, en: `${BASE_URL}/en/vol` } },
    },
  );

  // Destination pages
  for (const dest of DESTINATIONS) {
    const frUrl = `${BASE_URL}/destinations/${dest.iata.toLowerCase()}`;
    const enUrl = `${BASE_URL}/en/destinations/${dest.iata.toLowerCase()}`;
    const alts = { languages: { fr: frUrl, en: enUrl } };
    pages.push({
      url: frUrl,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      alternates: alts,
    });
    pages.push({
      url: enUrl,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.75,
      alternates: alts,
    });
  }

  return pages;
}
