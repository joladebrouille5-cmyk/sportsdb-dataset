const pad = (n: number): string => String(n).padStart(2, "0");

/** Local date as YYYY-MM-DD. */
export function dayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** ISO-8601 week of the local date, e.g. "2026-W53". */
export function weekKey(d: Date = new Date()): string {
  // Move to the Thursday of this ISO week: it carries the week's year.
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7));
  const jan4 = new Date(t.getFullYear(), 0, 4);
  const week = 1 + Math.round(((t.getTime() - jan4.getTime()) / 86_400_000 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
  return `${t.getFullYear()}-W${pad(week)}`;
}

/** Milliseconds to the next local midnight (built with a calendar date, so daylight-saving safe). */
export function msUntilNextDay(d: Date = new Date()): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - d.getTime();
}

/** Milliseconds to the local midnight that ends `day` (YYYY-MM-DD), or ends today if that day is past: what is claimed
 * once a day comes back then, however far the clock has been set back. */
export function msUntilDayAfter(day: string | null, now: Date = new Date()): number {
  const last = day !== null && day > dayKey(now) ? day : dayKey(now);
  const [y, m, d] = last.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d + 1).getTime() - now.getTime();
}
