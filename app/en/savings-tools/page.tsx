import type { Metadata } from "next";
import { SavingsCalculators } from "@/app/astuces/SavingsCalculators";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { SITE_URL } from "@/lib/siteConfig";

const heading = "Pay less: do the sums";
const title = `${heading} | Xalifly`;
const description = "Work out whether another airport, a flexible ticket or buying over there really costs you less.";
const url = `${SITE_URL}/en/savings-tools`;

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url },
  twitter: { card: "summary_large_image", title, description },
  alternates: {
    canonical: url,
    languages: { fr: `${SITE_URL}/astuces`, en: url, "x-default": `${SITE_URL}/astuces` },
  },
};

export default function EnSavingsToolsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <Header lang="en" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="mb-4 text-3xl font-black leading-tight text-fg sm:text-4xl">{heading}</h1>
        <SavingsCalculators lang="en" />
      </main>
      <Footer lang="en" />
    </div>
  );
}
