"use client";

import { useState } from "react";
import { flexBreakEven, payerComparison, positioningNet } from "@/lib/savingsMath";

type Lang = "fr" | "en";

const T = {
  fr: {
    intro: "Trois calculs à faire avant de payer. Saisissez vos propres chiffres, tous dans la même devise. Rien n’est envoyé ni enregistré.",
    missing: "Remplissez les champs pour voir le résultat.",
    position: {
      title: "Partir d’un autre aéroport",
      warn: "Billets séparés : la correspondance est à votre charge. En cas de retard, le second billet peut être perdu.",
      fields: { direct: "Prix depuis votre aéroport", other: "Prix depuis l’autre aéroport", transport: "Trajet pour vous y rendre (aller et retour)", night: "Nuit sur place (0 si inutile)", bags: "Bagages en plus sur ce billet" },
      saves: (v: string) => `Le détour fait économiser ${v}.`,
      costs: (v: string) => `Le détour coûte ${v} de plus.`,
      same: "Aucune différence : gardez le trajet simple.",
      total: (v: string) => `Coût total avec le détour : ${v}.`,
    },
    flex: {
      title: "Billet flexible ou non",
      warn: "Hypothèse : le billet flexible se modifie sans frais, et l’éventuel écart de tarif s’applique aux deux billets. Vérifiez les conditions.",
      fields: { basic: "Prix du billet de base", flex: "Prix du billet flexible", changeFee: "Frais de modification du billet de base" },
      nonRefundable: "Si le billet de base n’est pas modifiable, saisissez comme frais le prix d’un nouveau billet.",
      always: "Le billet flexible n’est pas plus cher : prenez-le.",
      never: "Le supplément atteint les frais de modification : le billet de base est préférable.",
      threshold: (p: number) => `Le billet flexible devient intéressant si vous avez plus de ${p} % de chances de modifier.`,
    },
    payer: {
      title: "Qui paie le billet ?",
      warn: "Comparez le même vol, avec les mêmes bagages et les mêmes conditions.",
      fields: { cardPrice: "Prix payé ici par carte", cardFeePct: "Frais de change de la carte (%)", localPrice: "Prix sur place, converti", transferFee: "Frais du transfert d’argent", marginPct: "Marge sur le taux de change (%)" },
      card: "Payer ici par carte coûte moins cher",
      transfer: "Envoyer l’argent et acheter sur place coûte moins cher",
      tie: "Les deux solutions coûtent le même prix.",
      detail: (c: string, t: string) => `Par carte : ${c}. Sur place : ${t}.`,
      by: (v: string) => `, de ${v}.`,
    },
  },
  en: {
    intro: "Three sums to do before paying. Type your own figures, all in the same currency. Nothing is sent or stored.",
    missing: "Fill in the fields to see the result.",
    position: {
      title: "Depart from another airport",
      warn: "Separate tickets: the connection is at your own risk. If you are late, the second ticket may be lost.",
      fields: { direct: "Price from your airport", other: "Price from the other airport", transport: "Getting there (both ways)", night: "Overnight stay (0 if none)", bags: "Extra bags on that ticket" },
      saves: (v: string) => `The detour saves ${v}.`,
      costs: (v: string) => `The detour costs ${v} more.`,
      same: "No difference: keep the simple trip.",
      total: (v: string) => `Total cost with the detour: ${v}.`,
    },
    flex: {
      title: "Flexible ticket or not",
      warn: "Assumption: the flexible ticket changes for free, and any fare difference applies to both tickets. Check the terms.",
      fields: { basic: "Basic fare price", flex: "Flexible fare price", changeFee: "Change fee on the basic fare" },
      nonRefundable: "If the basic fare cannot be changed, enter the price of a new ticket as the fee.",
      always: "The flexible fare is not more expensive: take it.",
      never: "The extra reaches the change fee: the basic fare is better.",
      threshold: (p: number) => `The flexible fare pays off if you have more than a ${p}% chance of changing.`,
    },
    payer: {
      title: "Who pays for the ticket?",
      warn: "Compare the same flight, with the same bags and the same terms.",
      fields: { cardPrice: "Price paid here by card", cardFeePct: "Card foreign exchange fee (%)", localPrice: "Price over there, converted", transferFee: "Money transfer fee", marginPct: "Exchange rate margin (%)" },
      card: "Paying here by card is cheaper",
      transfer: "Sending money and buying over there is cheaper",
      tie: "Both options cost the same.",
      detail: (c: string, t: string) => `By card: ${c}. Over there: ${t}.`,
      by: (v: string) => ` by ${v}.`,
    },
  },
};

// Returns the numbers only when every field holds a finite, non-negative amount.
// "1 200" works in both languages; "1,200" is twelve hundred in English, "1,2" is a decimal in French.
function parse<K extends string>(values: Record<K, string>, lang: Lang): Record<K, number> | null {
  const out = {} as Record<K, number>;
  for (const key of Object.keys(values) as K[]) {
    let raw = values[key].replace(/\s/g, "");
    if (lang === "en") raw = raw.replace(/,(?=\d{3}(?!\d))/g, "");
    raw = raw.replace(",", ".");
    const n = Number(raw);
    if (raw === "" || !Number.isFinite(n) || n < 0) return null;
    out[key] = n;
  }
  return out;
}

function useFields<K extends string>(keys: readonly K[], lang: Lang) {
  const [values, setValues] = useState(() => Object.fromEntries(keys.map((k) => [k, ""])) as Record<K, string>);
  return { values, numbers: parse(values, lang), set: (k: K, v: string) => setValues((s) => ({ ...s, [k]: v })) };
}

function Card<K extends string>({ id, title, warn, labels, fields, children }: {
  id: string; title: string; warn: string; labels: Record<K, string>;
  fields: { values: Record<K, string>; set: (k: K, v: string) => void }; children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20 rounded-2xl border border-border bg-surface p-5">
      <h2 id={`${id}-title`} className="text-xl font-black text-fg">{title}</h2>
      <p className="mt-1 text-sm text-muted">{warn}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(Object.keys(labels) as K[]).map((k) => (
          <label key={k} className="flex flex-col gap-1 text-sm font-semibold text-fg">
            {labels[k]}
            <input inputMode="decimal" value={fields.values[k]} onChange={(e) => fields.set(k, e.target.value)}
              className="min-h-[44px] rounded-lg border border-border bg-bg px-3 text-base font-normal text-fg" />
          </label>
        ))}
      </div>
      <div aria-live="polite" className="mt-4 rounded-lg bg-bg p-3 text-sm text-fg">{children}</div>
    </section>
  );
}

export function SavingsCalculators({ lang }: { lang: Lang }) {
  const t = T[lang];
  const money = (n: number) => new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-GB", { maximumFractionDigits: 2 }).format(n);
  const position = useFields(["direct", "other", "transport", "night", "bags"] as const, lang);
  const flex = useFields(["basic", "flex", "changeFee"] as const, lang);
  const payer = useFields(["cardPrice", "cardFeePct", "localPrice", "transferFee", "marginPct"] as const, lang);

  const net = position.numbers && positioningNet(position.numbers);
  const breakEven = flex.numbers && flexBreakEven(flex.numbers);
  const who = payer.numbers && payerComparison(payer.numbers);
  const missing = <p className="text-muted">{t.missing}</p>;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted">{t.intro}</p>
      <Card id="positioning" title={t.position.title} warn={t.position.warn} labels={t.position.fields} fields={position}>
        {net ? (
          <>
            <p className="font-bold">{net.saving > 0 ? t.position.saves(money(net.saving)) : net.saving < 0 ? t.position.costs(money(-net.saving)) : t.position.same}</p>
            <p>{t.position.total(money(net.total))}</p>
          </>
        ) : missing}
      </Card>
      <Card id="flex" title={t.flex.title} warn={`${t.flex.warn} ${t.flex.nonRefundable}`} labels={t.flex.fields} fields={flex}>
        {breakEven ? (
          <p className="font-bold">{breakEven.kind === "threshold" ? t.flex.threshold(breakEven.percent) : t.flex[breakEven.kind]}</p>
        ) : missing}
      </Card>
      <Card id="payer" title={t.payer.title} warn={t.payer.warn} labels={t.payer.fields} fields={payer}>
        {who ? (
          <>
            <p className="font-bold">{who.cheaper === "tie" ? t.payer.tie : `${t.payer[who.cheaper]}${t.payer.by(money(who.difference))}`}</p>
            <p>{t.payer.detail(money(who.card), money(who.transfer))}</p>
          </>
        ) : missing}
      </Card>
    </div>
  );
}
