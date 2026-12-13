// @ts-check
import { withSentryConfig } from "@sentry/nextjs";
import bundleAnalyzer from "@next/bundle-analyzer";
const withBundleAnalyzer = bundleAnalyzer({ enabled: process.env.ANALYZE === "true" });

const isSentryUploadEnvironment = process.env.VERCEL === "1";
const sentryServerUploadEnabled = Boolean(
  isSentryUploadEnvironment && process.env.SENTRY_DSN && process.env.SENTRY_AUTH_TOKEN,
);
const sentryClientUploadEnabled = Boolean(
  isSentryUploadEnvironment && process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.SENTRY_AUTH_TOKEN,
);
const sentryUploadEnabled = sentryServerUploadEnabled || sentryClientUploadEnabled;

const SECURITY_HEADERS = [
  // Prevent browsers from guessing content type (MIME sniffing)
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Block page from being embedded in iframes (clickjacking)
  { key: "X-Frame-Options", value: "DENY" },
  // Only send origin in Referer header (no path leakage)
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Disable unused browser features
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  // Cross-Origin policies for SharedArrayBuffer safety
  { key: "X-DNS-Prefetch-Control", value: "on" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  // proxy.ts sets the nonce-based Content-Security-Policy per request.
];

// City-name slug → IATA redirects.
// Inbound city-name URLs redirect because [route] expects 3-char IATA codes.
// The sitemap lists only the canonical IATA destinations.
const CITY_SLUG_REDIRECTS = [
  { source: "/flights/paris-dakar",         destination: "/flights/CDG-DSS", permanent: true },
  { source: "/flights/dakar-paris",         destination: "/flights/DSS-CDG", permanent: true },
  { source: "/flights/london-lagos",        destination: "/flights/LHR-LOS", permanent: true },
  { source: "/flights/paris-abidjan",       destination: "/flights/CDG-ABJ", permanent: true },
  { source: "/flights/paris-casablanca",    destination: "/flights/CDG-CMN", permanent: true },
  { source: "/flights/london-nairobi",      destination: "/flights/LHR-NBO", permanent: true },
  { source: "/flights/london-johannesburg", destination: "/flights/LHR-JNB", permanent: true },
  { source: "/flights/paris-new-york",      destination: "/flights/CDG-JFK", permanent: true },
  { source: "/flights/new-york-london",     destination: "/flights/JFK-LHR", permanent: true },
  { source: "/flights/dubai-london",        destination: "/flights/DXB-LHR", permanent: true },
  { source: "/flights/istanbul-london",     destination: "/flights/IST-LHR", permanent: true },
  { source: "/flights/paris-tokyo",         destination: "/flights/CDG-NRT", permanent: true },
  { source: "/flights/london-dubai",        destination: "/flights/LHR-DXB", permanent: true },
  { source: "/flights/london-singapore",    destination: "/flights/LHR-SIN", permanent: true },
  { source: "/flights/new-york-paris",      destination: "/flights/JFK-CDG", permanent: true },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Moved from experimental.serverComponentsExternalPackages in Next.js 15
  serverExternalPackages: ["web-push"],

  // Optimize image handling
  images: {
    formats: ["image/avif", "image/webp"],
    // Preserve the Next 15 image cache floor.
    minimumCacheTTL: 60,
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com", pathname: "/a/**" },
      { protocol: "https", hostname: "lh3.googleusercontent.com", pathname: "/a-/**" },
    ],
  },

  // Dynamic imports for heavy libraries — tree-shake large packages
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "@heroicons/react",
      "date-fns",
      "recharts",
    ],
  },

  // Compress responses
  compress: true,

  // Disable sourcemaps in production to reduce bundle size
  productionBrowserSourceMaps: false,

  async redirects() {
    return CITY_SLUG_REDIRECTS;
  },
  async headers() {
    return [
      {
        // Apply security headers to all routes
        source: "/(.*)",
        headers: SECURITY_HEADERS,
      },
    ];
  },
};

const configWithOptionalSentry = sentryUploadEnabled
  ? withSentryConfig(nextConfig, {
      // Sentry organization and project are read from SENTRY_ORG and SENTRY_PROJECT env vars.
      // Source maps are uploaded automatically on Vercel builds only.
      silent: true, // suppress "Creating release" logs

      release: {
        create: true,
        finalize: true,
      },
      sourcemaps: {
        disable: false,
        deleteSourcemapsAfterUpload: true,
        ignore: [
          ...(!sentryServerUploadEnabled ? ["**/.next/server/**"] : []),
          ...(!sentryClientUploadEnabled ? ["**/.next/static/**"] : []),
        ],
      },
      useRunAfterProductionCompileHook: true,
      widenClientFileUpload: false,
    })
  : nextConfig;

export default withBundleAnalyzer(configWithOptionalSentry);
