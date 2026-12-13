// A search for one day must never be priced with another day's fare.
jest.mock("@/lib/logger", () => ({ logError: jest.fn(), logWarn: jest.fn() }));

import { fetchV3, fetchMonthMatrix } from "@/lib/engine/travelpayouts";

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
