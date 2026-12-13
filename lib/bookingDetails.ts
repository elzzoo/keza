import type { FlightResult, FlightSegment } from "./engine/types";

const CABIN = {
  fr: { economy: "Économie", premium: "Économie premium", business: "Affaires", first: "Première" },
  en: { economy: "Economy", premium: "Premium economy", business: "Business", first: "First" },
};

export function bookingDetails(flight: FlightResult, program: string, lang: "fr" | "en", searchDate?: string): string {
  const fr = lang === "fr";
  const [outboundDate, returnDate] = (searchDate ?? "").split("/");
  const describeLeg = (label: string, from: string, to: string, date?: string, segments?: FlightSegment[]) => {
    const segmentLines = (segments ?? [])
      .filter((segment) => segment.flightNumber && segment.from && segment.to && segment.departure)
      .map((segment) => `${segment.flightNumber} · ${segment.from} → ${segment.to} · ${segment.departure.replace("T", " ")}`);
    const day = segments?.[0]?.departure.slice(0, 10) || date || (fr ? "Date à vérifier" : "Check date");
    return [`${label} · ${from} → ${to} · ${day}`, ...segmentLines].join("\n");
  };

  return [
    program,
    describeLeg(fr ? "Aller" : "Outbound", flight.from, flight.to, outboundDate, flight.outboundSegments),
    ...(flight.tripType === "roundtrip"
      ? [describeLeg(fr ? "Retour" : "Return", flight.to, flight.from, returnDate, flight.returnSegments)]
      : []),
    `${CABIN[lang][flight.cabin]} · ${flight.passengers} ${fr
      ? (flight.passengers === 1 ? "voyageur" : "voyageurs")
      : (flight.passengers === 1 ? "traveller" : "travellers")}`,
  ].join("\n");
}
