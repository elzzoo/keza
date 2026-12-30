// Shown wherever data/destinations.ts figures appear: they are typed in by hand,
// never fetched, so they must not read as fares or as advice for a trip.
export function IllustrativeNotice({ lang }: { lang: "fr" | "en" }) {
  return (
    <p role="note" className="mb-4 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-xs text-fg">
      {lang === "fr"
        ? "Repères saisis à la main, au départ de Dakar : ni des tarifs actuels, ni un conseil pour vos dates. Lancez une recherche pour comparer."
        : "Hand-entered reference figures from Dakar: not current fares and not advice for your dates. Run a search to compare."}
    </p>
  );
}
