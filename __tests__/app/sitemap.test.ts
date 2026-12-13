import sitemap from "@/app/sitemap";
import { SITE_URL } from "@/lib/siteConfig";
import { ROUTE_META } from "@/data/routeMeta";
import { iataToSlug } from "@/lib/routeSlug";
import { PROGRAMS } from "@/data/programs";

// Regression guard for the /vol vs /flights duplicate-content fix:
// /vol/[route] now canonicalizes to /flights/{ROUTE} (see app/vol/[route]/page.tsx),
// so the sitemap must not submit the non-canonical per-route /vol URLs —
// only the /vol index page and the equivalent /flights URLs (already listed
// via the POPULAR_ROUTES loop) should appear.
describe("sitemap", () => {
  const pages = sitemap();
  const urls = new Set(pages.map((p) => p.url));

  it("submits reciprocal FR and EN alternates for every canonical entry", () => {
    const byUrl = new Map(pages.map((page) => [page.url, page]));
    for (const page of pages) {
      const languages = page.alternates?.languages;
      expect(languages?.fr).toEqual(expect.any(String));
      expect(languages?.en).toEqual(expect.any(String));
      expect([languages?.fr, languages?.en]).toContain(page.url);
      for (const alternate of [languages?.fr, languages?.en]) {
        expect(byUrl.get(String(alternate))?.alternates?.languages).toEqual(languages);
      }
    }
  });

  it("includes the /vol and /en/vol index pages", () => {
    expect(urls.has(`${SITE_URL}/vol`)).toBe(true);
    expect(urls.has(`${SITE_URL}/en/vol`)).toBe(true);
  });

  it("does not submit per-route /vol/[route] URLs (non-canonical)", () => {
    for (const key of ROUTE_META.keys()) {
      const [from, to] = key.split("-");
      const slug = iataToSlug(from!, to!);
      expect(urls.has(`${SITE_URL}/vol/${slug}`)).toBe(false);
      expect(urls.has(`${SITE_URL}/en/vol/${slug}`)).toBe(false);
    }
  });

  it("still submits the equivalent /flights/[ROUTE] URL for every ROUTE_META entry", () => {
    // This is what /vol/[route] now canonicalizes to — must actually be present.
    for (const key of ROUTE_META.keys()) {
      expect(urls.has(`${SITE_URL}/flights/${key}`)).toBe(true);
      expect(urls.has(`${SITE_URL}/en/flights/${key}`)).toBe(true);
    }
  });

  it("submits only canonical IATA flight routes, not redirecting city slugs", () => {
    const flightUrls = pages
      .map((entry) => entry.url)
      .filter((url) => url.includes("/flights/"));

    expect(flightUrls.length).toBeGreaterThan(0);
    for (const url of flightUrls) {
      expect(url).toMatch(/^https:\/\/[^/]+\/(?:en\/)?flights\/[A-Z]{3}-[A-Z]{3}$/);
    }
    expect(urls.has(`${SITE_URL}/flights/paris-dakar`)).toBe(false);
    expect(urls.has(`${SITE_URL}/flights/CDG-DSS`)).toBe(true);
  });

  it("has no duplicate URLs", () => {
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const p of pages) {
      if (seen.has(p.url)) duplicates.push(p.url);
      seen.add(p.url);
    }
    expect(duplicates).toEqual([]);
  });

  it("includes canonical FR and EN programme detail pages", () => {
    for (const program of PROGRAMS) {
      expect(urls.has(`${SITE_URL}/programmes/${program.id}`)).toBe(true);
      expect(urls.has(`${SITE_URL}/en/programmes/${program.id}`)).toBe(true);
    }
  });
});
