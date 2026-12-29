import type { CalendarDay } from "./engine/types";

/** The `count` future days with a fare closest to `date`, in date order. */
export function nearestFares(days: CalendarDay[], date: string, today: string, count = 4): CalendarDay[] {
  const distance = (day: string) => Math.abs(Date.parse(day) - Date.parse(date));
  return days
    .filter((d) => d.price > 0 && d.date >= today && d.date !== date)
    .sort((a, b) => distance(a.date) - distance(b.date) || a.price - b.price)
    .slice(0, count)
    .sort((a, b) => a.date.localeCompare(b.date));
}
