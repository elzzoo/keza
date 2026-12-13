import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { checkProAccess } from "@/lib/proAccess";
import { ProClient } from "./ProClient";
import { SITE_URL } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Xalifly Pro — Alertes illimitées",
  description: "Xalifly Pro à 9 $ US par mois inclut les alertes illimitées et l’historique des prix sur 30 jours. Essai gratuit de 7 jours si vous êtes admissible.",
  alternates: {
    canonical: `${SITE_URL}/pro`,
    languages: { fr: `${SITE_URL}/pro`, en: `${SITE_URL}/en/pro` },
  },
  openGraph: {
    title: "Xalifly Pro — Alertes illimitées",
    description: "Alertes illimitées et historique des prix sur 30 jours",
    url: `${SITE_URL}/pro`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Xalifly Pro — Alertes illimitées",
    description: "Alertes illimitées et historique des prix sur 30 jours",
  },
  robots: "index, follow",
};

export default async function ProPage({
  searchParams,
}: {
  searchParams?: Promise<{ upgraded?: string; email?: string }>;
}) {
  const sp = await searchParams;
  const session = await getServerSession(authOptions);
  let proStatus = null;

  if (session?.user?.email) {
    proStatus = await checkProAccess(session.user.email);
  }

  return (
    <ProClient
      upgraded={sp?.upgraded === "1"}
      isLoggedIn={!!session?.user?.email}
      proStatus={proStatus}
      userEmail={session?.user?.email ?? undefined}
      initialEmail={sp?.email ?? undefined}
      lang="fr"
    />
  );
}
