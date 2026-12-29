import { nearestFares } from "@/lib/nearbyFares";

const day = (date: string, price = 100) => ({ date, price, stops: 0 });

it("keeps the closest future days, without the searched one, in date order", () => {
  const days = [day("2030-01-01"), day("2030-01-28"), day("2030-01-15"), day("2030-01-20"), day("2030-01-22"), day("2030-01-18")];
  expect(nearestFares(days, "2030-01-20", "2030-01-10", 3).map((d) => d.date))
    .toEqual(["2030-01-15", "2030-01-18", "2030-01-22"]);
});
