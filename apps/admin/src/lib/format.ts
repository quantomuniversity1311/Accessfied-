export { formatTime, formatDate, formatDay, formatDateTime, campusDate, CAMPUS_TZ } from "@quantum-access/api-client";

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
}

export function num(n: number | undefined | null) {
  return (n ?? 0).toLocaleString("en-IN");
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** "08:00" → "8:00 AM" (schedule rules are campus wall-clock times). */
export function wallTime(hhmm: string | undefined) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h! >= 12 ? "PM" : "AM";
  const hour = h! % 12 === 0 ? 12 : h! % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Adds days to a YYYY-MM-DD date (calendar arithmetic, no timezone). */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const MODE_LABEL: Record<string, string> = {
  SESSION: "Per session",
  DAILY: "Per day",
  UNLIMITED: "Unlimited",
};
