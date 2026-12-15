import type { Metadata } from "next";
import { SpecialFaresExplorer } from "@/app/tarifs-speciaux/SpecialFaresExplorer";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { SITE_URL } from "@/lib/siteConfig";

const heading = "Status-based fares";
const title = `${heading} | Xalifly`;
const description = "Browse youth and student fares by airline, with age ranges, terms and official sources.";
const url = `${SITE_URL}/en/special-fares`;

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url },
  twitter: { card: "summary_large_image", title, description },
  alternates: {
    canonical: url,
    languages: {
      fr: `${SITE_URL}/tarifs-speciaux`,
      en: url,
      "x-default": `${SITE_URL}/tarifs-speciaux`,
    },
  },
};

export default function EnSpecialFaresPage() {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <Header lang="en" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="mb-4 text-3xl font-black leading-tight text-fg sm:text-4xl">{heading}</h1>
        <SpecialFaresExplorer lang="en" />
      </main>
      <Footer lang="en" />
    </div>
  );
}
