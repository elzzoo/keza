"use client";

import { useId, useState } from "react";
import { getEligibleSpecialFares, SPECIAL_FARES } from "@/data/specialFares";
import { fareTranslations } from "./fareTranslations";

const texts = {
  fr: {
    ageInput: "Votre âge",
    student: "Je suis étudiant(e)",
    invalidAge: "Indiquez un âge en années entières, à partir de 0.",
    noResults: "Aucun tarif ne correspond à votre profil.",
    age: "Tranche d’âge",
    ageRange: (min: number, max: number) => `De ${min} à ${max} ans`,
    ageFrom: (min: number) => `À partir de ${min} ans`,
    ageTo: (max: number) => `Jusqu’à ${max} ans`,
    ageUnknown: "Non précisée",
    discount: "Réduction maximale",
    upTo: (pct: string) => `Jusqu’à ${pct}`,
    discountUnknown: "Pourcentage non confirmé",
    baggage: "Bagage",
    baggageUnknown: "Non précisé",
    conditions: "Conditions",
    official: "Confirmé sur le site de la compagnie",
    partial: "À confirmer auprès de la compagnie",
    source: "Source officielle",
    verified: "Vérifié le",
    reminder: "Les conditions changent : vérifiez toujours sur le site de la compagnie avant d’acheter.",
  },
  en: {
    ageInput: "Your age",
    student: "I am a student",
    invalidAge: "Enter a whole number for your age, starting at 0.",
    noResults: "No fares match your profile.",
    age: "Age range",
    ageRange: (min: number, max: number) => `Ages ${min} to ${max}`,
    ageFrom: (min: number) => `Ages ${min} and up`,
    ageTo: (max: number) => `Ages ${max} and under`,
    ageUnknown: "Unspecified",
    discount: "Maximum discount",
    upTo: (pct: string) => `Up to ${pct}`,
    discountUnknown: "Percentage unconfirmed",
    baggage: "Baggage",
    baggageUnknown: "Unspecified",
    conditions: "Terms",
    official: "Confirmed on the airline’s website",
    partial: "Check with the airline",
    source: "Official source",
    verified: "Verified on",
    reminder: "Terms change. Always check the airline’s website before buying.",
  },
};

const focusClasses = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";

export function SpecialFaresExplorer({ lang }: { lang: "fr" | "en" }) {
  const id = useId();
  const ageId = `${id}-age`;
  const studentId = `${id}-student`;
  const statusId = `${id}-status`;
  const [age, setAge] = useState("");
  const [badAgeInput, setBadAgeInput] = useState(false);
  const [isStudent, setIsStudent] = useState(false);
  const copy = texts[lang];
  const ageYears = Number(age);
  const invalidAge = badAgeInput || !Number.isSafeInteger(ageYears) || ageYears < 0;
  const fares = invalidAge ? [] : age === "" ? SPECIAL_FARES : getEligibleSpecialFares({ age: ageYears, isStudent });
  const dateFormat = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  const discountFormat = new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-GB", { style: "percent" });

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">{copy.reminder}</p>

      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 sm:flex-row sm:items-end sm:gap-8">
        <div>
          <label htmlFor={ageId} className="mb-2 block text-sm font-semibold text-fg">{copy.ageInput}</label>
          <input
            id={ageId}
            type="number"
            min={0}
            step={1}
            value={age}
            onChange={(event) => {
              setAge(event.currentTarget.value);
              setBadAgeInput(event.currentTarget.validity.badInput);
            }}
            aria-invalid={invalidAge || undefined}
            aria-describedby={invalidAge ? statusId : undefined}
            className={`w-full rounded-lg border border-border bg-bg px-3 py-2 text-fg sm:w-32 ${focusClasses}`}
          />
        </div>
        <label htmlFor={studentId} className="flex min-h-10 w-fit cursor-pointer items-center gap-3 text-sm font-semibold text-fg">
          <input
            id={studentId}
            type="checkbox"
            checked={isStudent}
            onChange={(event) => setIsStudent(event.currentTarget.checked)}
            className={`h-4 w-4 accent-primary ${focusClasses}`}
          />
          {copy.student}
        </label>
      </div>

      <div id={statusId} role="status" className={fares.length ? "sr-only" : "text-sm text-fg"}>
        {invalidAge ? copy.invalidAge : fares.length === 0 ? copy.noResults : null}
      </div>

      {fares.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {fares.map((fare) => {
            const translation = fareTranslations[fare.id]?.[lang];
            const headingId = `${id}-${fare.id}`;
            const ageRange = fare.ageMin === null
              ? fare.ageMax === null ? copy.ageUnknown : copy.ageTo(fare.ageMax)
              : fare.ageMax === null ? copy.ageFrom(fare.ageMin) : copy.ageRange(fare.ageMin, fare.ageMax);

            return (
              <article key={fare.id} aria-labelledby={headingId} className="flex flex-col rounded-2xl border border-border bg-surface p-5 sm:p-6">
                <p className="text-sm font-semibold text-muted">{translation?.airline ?? fare.airline}</p>
                <h2 id={headingId} className="mt-1 text-xl font-bold text-fg">{translation?.name ?? fare.name}</h2>
                <p className="mt-3 w-fit rounded-full border border-border bg-surface-2 px-2.5 py-1 text-xs font-semibold text-fg">
                  {copy[fare.confidence]}
                </p>

                <dl className="mt-5 space-y-2 text-sm">
                  <div>
                    <dt className="font-semibold text-fg">{copy.age}</dt>
                    <dd className="text-muted">{ageRange}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-fg">{copy.discount}</dt>
                    <dd className="text-muted">
                      {fare.maxDiscountPct === null ? copy.discountUnknown : (
                        <>
                          {copy.upTo(discountFormat.format(fare.maxDiscountPct / 100))}
                          {translation?.discountScope && ` ${translation.discountScope}`}
                        </>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-fg">{copy.baggage}</dt>
                    <dd className="text-muted">{translation?.extraBaggage ?? fare.extraBaggage ?? copy.baggageUnknown}</dd>
                  </div>
                </dl>

                <h3 className="mt-5 text-sm font-semibold text-fg">{copy.conditions}</h3>
                <ul className="mb-5 mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                  {(translation?.conditions ?? fare.conditions).map((condition) => <li key={condition}>{condition}</li>)}
                </ul>

                <div className="mt-auto flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-t border-border pt-4">
                  <a
                    href={fare.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`rounded-sm text-sm font-semibold text-fg underline underline-offset-4 ${focusClasses}`}
                  >
                    {copy.source}
                  </a>
                  <p className="text-sm text-muted">
                    {copy.verified} <time dateTime={fare.verifiedAt}>{dateFormat.format(new Date(fare.verifiedAt))}</time>
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
