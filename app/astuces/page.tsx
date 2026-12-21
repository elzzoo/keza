import type { Metadata } from "next";
import { SavingsCalculators } from "./SavingsCalculators";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { SITE_URL } from "@/lib/siteConfig";

const heading = "Payer moins : les calculs";
const title = `${heading} | Xalifly`;
const description = "Calculez si partir d’un autre aéroport, prendre un billet flexible ou faire payer sur place vous revient vraiment moins cher.";
const url = `${SITE_URL}/astuces`;

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url },
  twitter: { card: "summary_large_image", title, description },
  alternates: {
    canonical: url,
    languages: { fr: url, en: `${SITE_URL}/en/savings-tools`, "x-default": url },
  },
};

export default function SavingsToolsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <Header lang="fr" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="mb-4 text-3xl font-black leading-tight text-fg sm:text-4xl">{heading}</h1>
        <SavingsCalculators lang="fr" />
      </main>
      <Footer lang="fr" />
    </div>
  );
}
