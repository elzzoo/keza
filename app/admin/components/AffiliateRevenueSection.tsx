import { StatCard } from "./StatCard";

export function AffiliateRevenueSection({
  clicksToday,
  clicksTotal,
}: {
  clicksToday: number;
  clicksTotal: number;
}) {
  return (
    <div className="mt-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-700">
        Clics affiliés et ventes confirmées
      </h2>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          label="Clics aujourd'hui"
          value={clicksToday}
          sub="bouton Réserver"
          color="blue"
        />
        <StatCard
          label="Clics total"
          value={clicksTotal}
          sub="depuis le lancement"
          color="purple"
        />
        <StatCard
          label="Ventes confirmées"
          value="N/D"
          sub="aucune preuve de réservation"
          color="amber"
        />
        <StatCard
          label="Revenu confirmé"
          value="N/D"
          sub="aucune preuve de paiement"
          color="green"
        />
      </div>
    </div>
  );
}
