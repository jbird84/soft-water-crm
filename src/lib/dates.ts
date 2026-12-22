/** Date helpers. The business runs on one time zone (Settings → time zone). */

export const DEFAULT_TIME_ZONE = "America/Chicago";

/** "Dec 22, 2026, 3:42 PM" */
export function formatDateTime(iso: string, timeZone = DEFAULT_TIME_ZONE): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "Thu, Jan 14" for a YYYY-MM-DD date (no time zone shifting) */
export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** Wall-clock parts of `date` in a time zone. */
function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

/** The UTC instant of midnight on a wall-clock date in a time zone. */
export function zonedMidnight(year: number, month: number, day: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day);
  const p = zonedParts(new Date(guess), timeZone);
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - guess;
  return new Date(guess - offset);
}

export type Period = "day" | "month" | "year" | "all";

/** Start of today / this month / this year in the business time zone; null = all time. */
export function periodStart(period: Period, timeZone: string, now = new Date()): Date | null {
  if (period === "all") return null;
  const { year, month, day } = zonedParts(now, timeZone);
  if (period === "day") return zonedMidnight(year, month, day, timeZone);
  if (period === "month") return zonedMidnight(year, month, 1, timeZone);
  return zonedMidnight(year, 1, 1, timeZone);
}
