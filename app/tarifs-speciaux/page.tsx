import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { SITE_URL } from "@/lib/siteConfig";
import { SpecialFaresExplorer } from "./SpecialFaresExplorer";

const heading = "Tarifs réservés à un statut";
const title = `${heading} | Xalifly`;
const description = "Consultez les tarifs jeunes et étudiants par compagnie, avec les tranches d’âge, les conditions et les sources officielles.";
const url = `${SITE_URL}/tarifs-speciaux`;

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url },
  twitter: { card: "summary_large_image", title, description },
  alternates: {
    canonical: url,
    languages: {
      fr: url,
      en: `${SITE_URL}/en/special-fares`,
      "x-default": url,
    },
  },
};

export default function SpecialFaresPage() {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <Header lang="fr" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="mb-4 text-3xl font-black leading-tight text-fg sm:text-4xl">{heading}</h1>
        <SpecialFaresExplorer lang="fr" />
      </main>
      <Footer lang="fr" />
    </div>
  );
}
