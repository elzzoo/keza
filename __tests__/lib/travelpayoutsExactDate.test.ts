// A search for one day must never be priced with another day's fare.
jest.mock("@/lib/logger", () => ({ logError: jest.fn(), logWarn: jest.fn(), logInfo: jest.fn() }));

import { fetchFromTravelpayouts, fetchV3, fetchMonthMatrix, fetchRoundTripFromTravelpayouts } from "@/lib/engine/travelpayouts";

const reply = (data: unknown[]) => ({ ok: true, json: async () => ({ success: true, data }) });

beforeEach(() => { global.fetch = jest.fn(); });

it("v3 asks for the searched day and ignores other days", async () => {
  (global.fetch as jest.Mock).mockResolvedValue(reply([
    { price: 300, airline: "AF", departure_at: "2030-01-08T10:00:00Z" },
    { price: 900, airline: "AF", departure_at: "2030-01-20T10:00:00Z" },
  ]));
  const flights = await fetchV3("CDG", "JFK", "2030-01-20", false, "t");
  expect(flights.map(f => f.price)).toEqual([900]);
  expect(String((global.fetch as jest.Mock).mock.calls[0][0])).toContain("departure_at=2030-01-20");
});

it("month-matrix keeps only the searched day", async () => {
  (global.fetch as jest.Mock).mockResolvedValue(reply([
    { value: 300, depart_date: "2030-01-08", number_of_changes: 0, duration: 500 },
    { value: 900, depart_date: "2030-01-20", number_of_changes: 0, duration: 500 },
  ]));
  const flights = await fetchMonthMatrix("CDG", "JFK", "2030-01-20", false, "t");
  expect(flights.map(f => f.price)).toEqual([900]);
});

it("shares the search budget across retries and airport variants", async () => {
  jest.useFakeTimers();
  const previousToken = process.env.TRAVELPAYOUTS_TOKEN;
  process.env.TRAVELPAYOUTS_TOKEN = "test-token";
  const timeout = jest.spyOn(AbortSignal, "timeout").mockImplementation(ms => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });
  (global.fetch as jest.Mock).mockImplementation((_url, { signal }: RequestInit) =>
    new Promise((_resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    })
  );

  try {
    const start = Date.now();
    const elapsed = fetchFromTravelpayouts("DSS", "CDG", "2030-01-20", false)
      .then(() => Date.now() - start);
    await jest.advanceTimersByTimeAsync(120_000);
    expect(await elapsed).toBeLessThanOrEqual(8_000);
    expect(global.fetch).toHaveBeenCalledTimes(3);
  } finally {
    if (previousToken === undefined) delete process.env.TRAVELPAYOUTS_TOKEN;
    else process.env.TRAVELPAYOUTS_TOKEN = previousToken;
    timeout.mockRestore();
    jest.useRealTimers();
  }
});

it("keeps the exact-day matrix fare when airline discovery reaches the deadline", async () => {
  jest.useFakeTimers();
  const previousToken = process.env.TRAVELPAYOUTS_TOKEN;
  process.env.TRAVELPAYOUTS_TOKEN = "test-token";
  const timeout = jest.spyOn(AbortSignal, "timeout").mockImplementation(ms => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });

  const fetchMock = global.fetch as jest.Mock;
  fetchMock.mockImplementation((request: string, { signal }: RequestInit) => {
    const url = new URL(request);
    if (url.pathname.endsWith("/month-matrix")) {
      return Promise.resolve(reply([{ value: 700, depart_date: "2030-01-20", number_of_changes: 1 }]));
    }
    if (url.searchParams.has("departure_at")) return Promise.resolve(reply([]));
    return new Promise((_resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  });

  try {
    const result = fetchFromTravelpayouts("CDG", "JFK", "2030-01-20", false, Date.now() + 1_000);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(await result).toEqual([expect.objectContaining({ price: 700, from: "CDG", to: "JFK" })]);
    expect(fetchMock.mock.calls.filter(([request]) => new URL(request).searchParams.has("token"))).toHaveLength(1);
  } finally {
    if (previousToken === undefined) delete process.env.TRAVELPAYOUTS_TOKEN;
    else process.env.TRAVELPAYOUTS_TOKEN = previousToken;
    timeout.mockRestore();
    jest.useRealTimers();
  }
});

it("round-trip fares must match both requested dates", async () => {
  const previousToken = process.env.TRAVELPAYOUTS_TOKEN;
  process.env.TRAVELPAYOUTS_TOKEN = "test-token";
  (global.fetch as jest.Mock).mockResolvedValue(reply([
    { price: 300, airline: "AF", departure_at: "2030-01-20T10:00:00Z", return_at: "2030-02-02T10:00:00Z" },
    { price: 640, airline: "AF", departure_at: "2030-01-20T10:00:00Z", return_at: "2030-01-27T10:00:00Z", transfers: 0, return_transfers: 1 },
  ]));
  try {
    const flights = await fetchRoundTripFromTravelpayouts("CDG", "JFK", "2030-01-20", "2030-01-27", false);
    expect(flights).toEqual([expect.objectContaining({ price: 640, stops: 1, roundTrip: true })]);
    const url = String((global.fetch as jest.Mock).mock.calls[0][0]);
    expect(url).toContain("return_at=2030-01-27");
    expect(url).toContain("one_way=false");
  } finally {
    if (previousToken === undefined) delete process.env.TRAVELPAYOUTS_TOKEN;
    else process.env.TRAVELPAYOUTS_TOKEN = previousToken;
  }
});
