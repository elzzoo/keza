import "server-only";
import { redis } from "../redis";
import { loadPromotions, applyPromotions } from "../promotions/engine";
import type { NormalizedFlight } from "../promotions/engine";
import { getEffectivePrices } from "../costEngine";
import { fetchFromDuffel } from "../duffelProvider";
import { fetchFromAmadeus } from "../amadeusProvider";
import type { SearchParams, FlightResult } from "./types";
import { fetchFromTravelpayouts, fetchRoundTripFromTravelpayouts } from "./travelpayouts";
import { ROUTE_AIRLINE_SUPPLEMENTS } from "./supplements";
import { enrich, filterByStops } from "./enrich";
import { logError } from "../logger";
import { CACHE_VERSION } from "./index";
import { buildSearchCacheKey } from "../searchCacheKey";
import { isUsableSearchCache, searchCacheTtl } from "./searchCache";
import { CONFIDENCE_PENALTY, TRAVELPAYOUTS_SEARCH_BUDGET_MS } from "./constants";
import { applyP52Scoring } from "./scoring";
import { applyHomeCarrierGuarantees } from "./homeCarrierGuarantees";
import { recordHighConfidenceObservations } from "./observations";
import {
  mergeProviderFlights,
  prependDirectTravelpayoutsFallback,
} from "./providers";

type Promotions = Awaited<ReturnType<typeof loadPromotions>>;
const PRICING_PREFETCH_DELAY_MS = 150;

function loadPricing() {
  return Promise.all([
    getEffectivePrices().catch(() => new Map<string, number>()),
    loadPromotions().catch(() => []),
  ]);
}

// ─── Asynchronous enrichment: parallelize enrich() across all flights ───
async function buildResults(
  outbound: NormalizedFlight[],
  returnFlights: NormalizedFlight[],
  params: SearchParams,
  effectivePrices: Map<string, number>,
  promotions: Promotions,
  searchId: string,
): Promise<FlightResult[]> {
  const {
    cabin = "economy", passengers = 1, userPrograms = [],
    tripType = "oneway", date, returnDate, cardMarket,
  } = params;

  const withPromos     = applyPromotions(outbound, promotions);
  const returnWithPromos = returnFlights.length ? applyPromotions(returnFlights, promotions) : [];

  const cheapestReturn = returnWithPromos.length
    ? returnWithPromos.reduce((best, f) => (f.price < best.price ? f : best), returnWithPromos[0])
    : undefined;

  function bestReturnFor(of: NormalizedFlight): NormalizedFlight | undefined {
    if (!returnWithPromos.length) return undefined;
    const outSet = new Set(of.airlines);
    const same = returnWithPromos.filter(r => r.airlines.some(a => outSet.has(a)));
    return same.length > 0
      ? same.reduce((best, f) => (f.price < best.price ? f : best), same[0])
      : cheapestReturn;
  }

  // Without any return leg a one-way fare would pose as the round-trip price.
  const priceable = tripType === "roundtrip" && !returnWithPromos.length
    ? withPromos.filter(f => f.roundTrip)
    : withPromos;

  // Parallelize enrich() for all flights via Promise.all
  const results: FlightResult[] = await Promise.all(
    priceable.map(f => Promise.resolve(
      enrich(f, cabin, passengers, userPrograms, tripType, effectivePrices, f.roundTrip ? undefined : bestReturnFor(f), date!, returnDate, cardMarket)
    ))
  );

  // Attach searchId to each result
  results.forEach(r => {
    r.searchId = searchId;
  });

  const userProgramsSet = new Set(userPrograms);
  const effectiveCost = (r: FlightResult) => {
    const pen = CONFIDENCE_PENALTY[r.priceConfidence ?? "LOW"] ?? 1.05;
    const baseCost = (r.milesCost > 0 ? Math.min(r.cashCost, r.milesCost) : r.cashCost) * pen;
    // Boost (5% lower cost) if best program matches user's programs
    const userProgramBoost = r.bestOption && userProgramsSet.has(r.bestOption.program) ? 0.95 : 1.0;
    return baseCost * userProgramBoost;
  };
  results.sort((a, b) => effectiveCost(a) - effectiveCost(b) || (a.totalPrice ?? 0) - (b.totalPrice ?? 0));
  return results;
}

/**
 * Publish the first usable itinerary batch, then return the merged results.
 * Travelpayouts stops first to leave time for final enrichment and serialization.
 */
export async function searchEngineStream(
  params: SearchParams,
  onPartial: (results: FlightResult[]) => void,
  requestId?: string,
  travelpayoutsDeadline = Date.now() + TRAVELPAYOUTS_SEARCH_BUDGET_MS,
): Promise<FlightResult[]> {
  try {
    const {
      from, to, date, returnDate,
      tripType    = "oneway",
      stops       = "any",
      cabin       = "economy",
      passengers  = 1,
      userPrograms = [],
      cardMarket,
    } = params;

    const directOnly  = stops === "direct";
    const isRoundtrip = tripType === "roundtrip" && !!returnDate;
    const cacheKey = buildSearchCacheKey(CACHE_VERSION, {
      from,
      to,
      date: date!,
      tripType,
      returnDate,
      stops,
      cabin,
      passengers,
      userPrograms,
      cardMarket,
    });

    // Skip enrichment reads on fast cache hits. Overlap them with slow cache
    // lookups while keeping provider calls gated on a miss.
    let prefetch: ReturnType<typeof loadPricing> | undefined;
    const prefetchTimer = setTimeout(() => { prefetch = loadPricing(); }, PRICING_PREFETCH_DELAY_MS);
    const cached = await redis.get<FlightResult[]>(cacheKey)
      .catch(() => null)
      .finally(() => clearTimeout(prefetchTimer));
    if (isUsableSearchCache(cached) && date! >= new Date().toISOString().slice(0, 10)) {
      const searchId = crypto.randomUUID();
      const cachedResults = cached.map(result => ({ ...result, searchId }));
      return applyP52Scoring(cachedResults, { skipIfAlreadyScored: true, logPrefix: "[engine/stream]" });
    }

    const searchId = crypto.randomUUID();
    const pricing = prefetch ?? loadPricing();
    const providers = {
      duffelOutbound: [] as NormalizedFlight[],
      amadeusOutbound: [] as NormalizedFlight[],
      tpOutbound: [] as NormalizedFlight[],
      duffelReturn: [] as NormalizedFlight[],
      amadeusReturn: [] as NormalizedFlight[],
      tpReturn: [] as NormalizedFlight[],
    };

    const mergeLeg = (leg: "Outbound" | "Return") => mergeProviderFlights(
      providers[`tp${leg}`], providers[`duffel${leg}`], providers[`amadeus${leg}`],
    );

    const roundTripFares = isRoundtrip
      ? fetchRoundTripFromTravelpayouts(from, to, date!, returnDate!, directOnly, travelpayoutsDeadline)
          .catch((): NormalizedFlight[] => [])
      : Promise.resolve([] as NormalizedFlight[]);

    let partialBatch: Promise<void> | undefined;
    let collecting = true;
    async function collect(key: keyof typeof providers, pending: Promise<NormalizedFlight[]>) {
      const flights = await pending.catch((): NormalizedFlight[] => []);
      if (!collecting || !flights.length) return;
      providers[key] = flights;
      if (partialBatch) return;

      const outbound = filterByStops(mergeLeg("Outbound"), stops);
      const inbound = filterByStops(mergeLeg("Return"), stops);
      if (!outbound.length || (isRoundtrip && !inbound.length)) return;
      partialBatch = pricing.then(async ([effectivePrices, promotions]) => {
        const results = await buildResults(outbound, inbound, params, effectivePrices, promotions, searchId);
        if (results.length) onPartial(results);
      }).catch(err => logError("[engine/stream] partial enrichment failed", err, { requestId }));
    }

    const pending = [
      collect("duffelOutbound", fetchFromDuffel(from, to, date!, cabin, passengers)),
      collect("amadeusOutbound", fetchFromAmadeus(from, to, date!, cabin, passengers)),
      collect("tpOutbound", fetchFromTravelpayouts(from, to, date!, directOnly, travelpayoutsDeadline)),
    ];
    if (isRoundtrip) {
      pending.push(
        collect("duffelReturn", fetchFromDuffel(to, from, returnDate!, cabin, passengers)),
        collect("amadeusReturn", fetchFromAmadeus(to, from, returnDate!, cabin, passengers)),
        collect("tpReturn", fetchFromTravelpayouts(to, from, returnDate!, directOnly, travelpayoutsDeadline)),
      );
    }

    // Give Travelpayouts time to settle after aborting its last attempt.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const providerCutoff = new Promise<false>(resolve => {
      timer = setTimeout(() => resolve(false), Math.max(0, travelpayoutsDeadline + 250 - Date.now()));
    });
    const providersComplete = await Promise.race([Promise.all(pending).then(() => true), providerCutoff])
      .finally(() => {
        collecting = false;
        clearTimeout(timer);
      });

    const [effectivePrices, promotions] = await pricing;
    await partialBatch;
    const rawOutbound = mergeLeg("Outbound");

    // ROUTE_AIRLINE_SUPPLEMENTS: synthetic entries for carriers not in any provider
    const syntheticFlights: NormalizedFlight[] = [];
    {
      const suppKey     = `${from.toUpperCase()}-${to.toUpperCase()}`;
      const suppAirlines = ROUTE_AIRLINE_SUPPLEMENTS[suppKey] ?? [];
      const covered      = new Set(rawOutbound.flatMap(f => f.airlines));
      const cheapestRaw  = rawOutbound.length > 0
        ? rawOutbound.reduce((best, f) => f.price < best.price ? f : best, rawOutbound[0])
        : undefined;
      if (cheapestRaw && cheapestRaw.price > 0) {
        for (const airline of suppAirlines) {
          if (!covered.has(airline)) {
            syntheticFlights.push({
              from, to, price: cheapestRaw.price, airlines: [airline], stops: 0,
              isSupplemental: true, source: "SYNTHETIC", priceConfidence: "ESTIMATED",
              cabinResolved: cheapestRaw.cabinResolved ?? false,
            });
          }
        }
      }
    }

    // Recover directs for both legs in parallel within the same provider budget.
    const [recoveredOutbound, recoveredReturn] = await Promise.all([
      prependDirectTravelpayoutsFallback(rawOutbound, {
        enabled: !directOnly,
        fetchDirectFlights: () => fetchFromTravelpayouts(from, to, date!, true, travelpayoutsDeadline),
      }),
      isRoundtrip
        ? prependDirectTravelpayoutsFallback(mergeLeg("Return"), {
            enabled: !directOnly,
            fetchDirectFlights: () => fetchFromTravelpayouts(to, from, returnDate!, true, travelpayoutsDeadline),
          })
        : Promise.resolve([]),
    ]);
    const outbound = filterByStops(recoveredOutbound, stops);
    const returnFlights = filterByStops(recoveredReturn, stops);

    // The two one-way caches often cannot be paired; a cached round-trip fare can.
    const unpaired = isRoundtrip && (!outbound.length || !returnFlights.length);
    const results = await buildResults(
      unpaired ? filterByStops(await roundTripFares, stops) : outbound,
      returnFlights, params, effectivePrices, promotions, searchId,
    );

    // Synthetic + Home Carrier Guarantee (appended after sorted real results)
    const syntheticResults: FlightResult[] = syntheticFlights.map(f => {
      const synRet: NormalizedFlight | undefined = tripType === "roundtrip"
        ? { ...f, from: f.to ?? "", to: f.from ?? "" }
        : undefined;
      const r = enrich(f, cabin, passengers, userPrograms, tripType, effectivePrices, synRet, date!, returnDate, cardMarket);
      r.searchId = searchId;
      return r;
    });
    let allResults = [...results, ...syntheticResults];

    allResults = applyHomeCarrierGuarantees({
      results: allResults,
      outbound,
      params: { from, to, date: date!, returnDate, cabin, passengers, tripType, userPrograms, cardMarket },
      effectivePrices,
      searchId,
    });

    recordHighConfidenceObservations(results, { from, to, cabin });

    allResults = await applyP52Scoring(allResults, { logPrefix: "[engine/stream]" });

    // Cache only when at least one itinerary has provider prices.
    const cacheTtl = searchCacheTtl(allResults);
    if (providersComplete && Date.now() < travelpayoutsDeadline && results.length > 0 && cacheTtl > 0) {
      await redis.set(cacheKey, allResults, { ex: cacheTtl, nx: true }).catch(err => {
        logError("[engine/stream] cache write failed", err, { requestId });
      });
    }

    return allResults;
  } catch (err) {
    logError("[engine/stream] unhandled error", err, { requestId });
    throw err;
  }
}
