// Always-future date for tests — 90 days from test execution
const FUTURE_DATE = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const mockSearchEngine = jest.fn();
const mockGetForexRate = jest.fn();
const mockRedisGet = jest.fn();
const mockRedisSet = jest.fn();
const mockRedisIncr = jest.fn();
const mockRedisIncrby = jest.fn();
const mockRedisExpire = jest.fn();
const mockRedisZincrby = jest.fn();
const mockRateLimitResponse = jest.fn();

jest.mock("@/lib/engine", () => ({
  searchEngine: (...args: unknown[]) => mockSearchEngine(...args),
  CACHE_VERSION: "vTEST",
}));

jest.mock("@/lib/autoCalibrate", () => ({
  getForexRate: (...args: unknown[]) => mockGetForexRate(...args),
}));

jest.mock("@/lib/redis", () => ({
  redis: {
    get: (...args: unknown[]) => mockRedisGet(...args),
    set: (...args: unknown[]) => mockRedisSet(...args),
    incr: (...args: unknown[]) => mockRedisIncr(...args),
    incrby: (...args: unknown[]) => mockRedisIncrby(...args),
    expire: (...args: unknown[]) => mockRedisExpire(...args),
    zincrby: (...args: unknown[]) => mockRedisZincrby(...args),
  },
}));

jest.mock("@/lib/ratelimit", () => ({
  rateLimitResponse: (...args: unknown[]) => mockRateLimitResponse(...args),
}));

jest.mock("@/lib/logger", () => ({
  logError: jest.fn(),
  logWarn: jest.fn(),
  logInfo: jest.fn(),
}));

import { POST } from "@/app/api/search/route";

const FLIGHT_RESULT = {
  id: "f1",
  airline: "Air France",
  from: "CDG",
  to: "DSS",
  date: FUTURE_DATE,
  price: 450,
  miles: 30000,
  cabin: "economy",
};

function makeRequest(body: object): Request {
  return new Request("http://localhost/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const VALID_BODY = {
  from: "CDG",
  to: "DSS",
  date: FUTURE_DATE,
  cabin: "economy",
  tripType: "oneway",
  stops: "any",
  passengers: 1,
};

describe("POST /api/search", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRateLimitResponse.mockResolvedValue(null); // not rate limited by default
    mockGetForexRate.mockResolvedValue(605);
    mockRedisGet.mockResolvedValue(null);
    mockRedisSet.mockResolvedValue("OK");
    mockRedisIncr.mockResolvedValue(1);
    mockRedisIncrby.mockResolvedValue(1);
    mockRedisExpire.mockResolvedValue(1);
    mockRedisZincrby.mockResolvedValue(1);
  });

  describe("input validation", () => {
    it("returns 400 when from is missing", async () => {
      const res = await POST(makeRequest({ ...VALID_BODY, from: undefined }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/Invalid input/);
    });

    it("returns 400 when to is missing", async () => {
      const res = await POST(makeRequest({ ...VALID_BODY, to: undefined }));
      expect(res.status).toBe(400);
    });

    it("returns 400 when date is missing", async () => {
      const res = await POST(makeRequest({ ...VALID_BODY, date: undefined }));
      expect(res.status).toBe(400);
    });

    it("returns 400 when from is not a valid IATA code", async () => {
      const res = await POST(makeRequest({ ...VALID_BODY, from: "invalid" }));
      expect(res.status).toBe(400);
    });

    it("returns 400 when date format is invalid", async () => {
      const res = await POST(makeRequest({ ...VALID_BODY, date: "01/06/2025" }));
      expect(res.status).toBe(400);
    });

    it("uppercases lowercase IATA codes", async () => {
      mockSearchEngine.mockResolvedValue([FLIGHT_RESULT]);
      const res = await POST(makeRequest({ ...VALID_BODY, from: "cdg", to: "dss" }));
      expect(res.status).toBe(200);
      expect(mockSearchEngine).toHaveBeenCalledWith(
        expect.objectContaining({ from: "CDG", to: "DSS" }),
        expect.any(String),
        expect.anything()
      );
    });

    it("accepts passengers within 1–9", async () => {
      mockSearchEngine.mockResolvedValue([FLIGHT_RESULT]);
      const res = await POST(makeRequest({ ...VALID_BODY, passengers: 9 }));
      expect(res.status).toBe(200);
      expect(mockSearchEngine).toHaveBeenCalledWith(
        expect.objectContaining({ passengers: 9 }),
        expect.any(String),
        expect.anything()
      );
    });

    it("rejects passengers outside 1–9 instead of silently clamping", async () => {
      // Previously silently clamped to 9 with no error — see app/api/search/route.ts
      const res = await POST(makeRequest({ ...VALID_BODY, passengers: 99 }));
      expect(res.status).toBe(400);
      expect(mockSearchEngine).not.toHaveBeenCalled();
    });

    it("rejects same origin and destination immediately (no engine call)", async () => {
      // Previously a well-formed but nonsensical CDG-CDG search fell through
      // to a full ~8s engine search that always returned 0 results.
      const res = await POST(makeRequest({ ...VALID_BODY, from: "CDG", to: "CDG" }));
      expect(res.status).toBe(400);
      expect(mockSearchEngine).not.toHaveBeenCalled();
    });

    it("defaults cabin to economy when unknown value provided", async () => {
      mockSearchEngine.mockResolvedValue([FLIGHT_RESULT]);
      const res = await POST(makeRequest({ ...VALID_BODY, cabin: "helicopter" }));
      expect(res.status).toBe(200);
      expect(mockSearchEngine).toHaveBeenCalledWith(
        expect.objectContaining({ cabin: "economy" }),
        expect.any(String),
        expect.anything()
      );
    });

    it("returns 400 when returnDate is equal to departure date for roundtrip", async () => {
      const res = await POST(makeRequest({
        ...VALID_BODY,
        tripType: "roundtrip",
        returnDate: FUTURE_DATE,
        date: FUTURE_DATE,
      }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Return date must be after departure date");
    });

    it("returns 400 when returnDate is before departure date for roundtrip", async () => {
      const departureDate = FUTURE_DATE;
      const earlierDate = new Date(new Date(departureDate).getTime() - 1 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const res = await POST(makeRequest({
        ...VALID_BODY,
        tripType: "roundtrip",
        returnDate: earlierDate,
        date: departureDate,
      }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Return date must be after departure date");
    });

    it("returns 400 for roundtrip with missing returnDate, engine not called", async () => {
      const res = await POST(makeRequest({ ...VALID_BODY, tripType: "roundtrip" }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Return date is required for roundtrip searches");
      expect(mockSearchEngine).not.toHaveBeenCalled();
    });

    it("returns 400 for roundtrip with empty returnDate, engine not called", async () => {
      const res = await POST(makeRequest({ ...VALID_BODY, tripType: "roundtrip", returnDate: "" }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Return date is required for roundtrip searches");
      expect(mockSearchEngine).not.toHaveBeenCalled();
    });

    it("returns 400 for roundtrip with malformed returnDate, engine not called", async () => {
      const res = await POST(makeRequest({ ...VALID_BODY, tripType: "roundtrip", returnDate: "not-a-date" }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Return date is required for roundtrip searches");
      expect(mockSearchEngine).not.toHaveBeenCalled();
    });

    it("returns 400 for roundtrip with past returnDate, engine not called", async () => {
      const pastDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const res = await POST(makeRequest({ ...VALID_BODY, tripType: "roundtrip", returnDate: pastDate }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Return date is required for roundtrip searches");
      expect(mockSearchEngine).not.toHaveBeenCalled();
    });

    it("returns 400 for roundtrip with returnDate more than 1 year away, engine not called", async () => {
      const tooFar = new Date(Date.now() + 400 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const res = await POST(makeRequest({ ...VALID_BODY, tripType: "roundtrip", returnDate: tooFar }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Return date is required for roundtrip searches");
      expect(mockSearchEngine).not.toHaveBeenCalled();
    });

    it("allows roundtrip when returnDate is after departure date", async () => {
      mockSearchEngine.mockResolvedValue([FLIGHT_RESULT]);
      const departureDate = FUTURE_DATE;
      const returnDate = new Date(new Date(departureDate).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const res = await POST(makeRequest({
        ...VALID_BODY,
        tripType: "roundtrip",
        returnDate,
        date: departureDate,
      }));
      expect(res.status).toBe(200);
      expect(mockSearchEngine).toHaveBeenCalledWith(
        expect.objectContaining({ tripType: "roundtrip", returnDate }),
        expect.any(String),
        expect.anything()
      );
    });
  });

  describe("successful search", () => {
    it.each([
      ["DUFFEL", "duffel"],
      ["AMADEUS", "amadeus"],
      ["TP", "travelpayouts"],
      ["SYNTHETIC", "synthetic"],
      [undefined, "unknown"],
    ])("reports primary source %s as %s", async (source, expected) => {
      mockSearchEngine.mockResolvedValue([{ ...FLIGHT_RESULT, source }]);

      const res = await POST(makeRequest(VALID_BODY));

      expect(res.status).toBe(200);
      expect(res.headers.get("x-provider-source")).toBe(expected);
    });

    it("returns results with forexRate and count", async () => {
      mockSearchEngine.mockResolvedValue([FLIGHT_RESULT]);
      const res = await POST(makeRequest(VALID_BODY));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.results).toHaveLength(1);
      expect(body.count).toBe(1);
      expect(body.forexRate).toBe(605);
      expect(body.partial).toBe(false);
    });

    it("returns empty results when engine returns empty array", async () => {
      mockSearchEngine.mockResolvedValue([]);
      const res = await POST(makeRequest(VALID_BODY));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.results).toHaveLength(0);
      expect(body.count).toBe(0);
      expect(res.headers.get("x-provider-source")).toBe("none");
    });

    it("includes X-Response-Time header with duration in milliseconds", async () => {
      mockSearchEngine.mockResolvedValue([FLIGHT_RESULT]);
      const res = await POST(makeRequest(VALID_BODY));
      expect(res.status).toBe(200);
      const responseTimeHeader = res.headers.get("x-response-time");
      expect(responseTimeHeader).toBeTruthy();
      expect(responseTimeHeader).toMatch(/^\d+ms$/);
    });
  });

  describe("rate limiting", () => {
    it("returns 429 when rate limited", async () => {
      const { NextResponse } = await import("next/server");
      mockRateLimitResponse.mockResolvedValue(
        NextResponse.json({ error: "Too many requests" }, { status: 429 })
      );
      const res = await POST(makeRequest(VALID_BODY));
      expect(res.status).toBe(429);
    });
  });

  describe("error handling", () => {
    it("returns 500 when searchEngine throws", async () => {
      mockSearchEngine.mockRejectedValue(new Error("engine failure"));
      const res = await POST(makeRequest(VALID_BODY));
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.error).toBe("Search failed");
      expect(body.results).toEqual([]);
    });

    it("returns 400 (not 500) for malformed JSON", async () => {
      // request.json() throws a SyntaxError on unparseable bodies — that's a
      // client error, but it used to fall into the catch-all below and come
      // back as a 500 "Search failed" like a real server-side engine failure.
      const req = new Request("http://localhost/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{ invalid json }",
      });
      const res = await POST(req);
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid JSON body");
    });
  });
});
