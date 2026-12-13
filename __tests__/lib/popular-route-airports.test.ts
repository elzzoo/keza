import { AIRPORTS } from "@/data/airports";
import { ROUTE_META } from "@/data/routeMeta";

// A route listed on /vol without both airports renders a 404.
test("every listed route has both airports", () => {
  const known = new Set(AIRPORTS.map((a) => a.code));
  const missing = Array.from(ROUTE_META.keys()).flatMap((key) => key.split("-")).filter((code) => !known.has(code));
  expect(Array.from(new Set(missing))).toEqual([]);
});
