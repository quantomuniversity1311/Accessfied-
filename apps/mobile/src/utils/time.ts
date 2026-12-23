/**
 * Campus time. Sessions, "today" and every displayed time follow the campus timezone
 * (Asia/Kolkata), whatever the phone is set to; the server stores UTC instants.
 * Asia/Kolkata has been UTC+05:30 without daylight saving since 1945, so a fixed offset is exact
 * and avoids depending on the timezone data of each JavaScript engine.
 */
const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;
export const CAMPUS_OFFSET_MS = 330 * MINUTE;

/** Keeps "1:05 PM" on one line. */
const NBSP = '\u00A0';

/** Epoch milliseconds from an ISO instant, or undefined. */
export const toMs = (iso: string | null | undefined): number | undefined => {
  if (!iso) return undefined;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : undefined;
};

/** Campus wall clock for an instant, as a UTC Date whose fields read in campus time. */
const wall = (at: number) => new Date(at + CAMPUS_OFFSET_MS);

export function toMinutes(clock: string): number {
  const [hours = '0', minutes = '0'] = clock.split(':');
  return Number(hours) * 60 + Number(minutes);
}

export function minuteOfDay(at: number): number {
  const date = wall(at);
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

/** "HH:mm" in campus time. */
export function clockOf(at: number): string {
  const date = wall(at);
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

/** Instant of campus midnight on the day of `at`. */
export function startOfDay(at: number): number {
  return Math.floor((at + CAMPUS_OFFSET_MS) / DAY) * DAY - CAMPUS_OFFSET_MS;
}

export function sameDay(a: number, b: number): boolean {
  return startOfDay(a) === startOfDay(b);
}

/** Campus date "YYYY-MM-DD", the form the API's date filters take. */
export function campusDate(at: number): string {
  return wall(at).toISOString().slice(0, 10);
}

export function formatMinutes(minute: number): string {
  const wrapped = ((minute % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  const minutes = String(wrapped % 60).padStart(2, '0');
  return `${((hours + 11) % 12) + 1}:${minutes}${NBSP}${hours >= 12 ? 'PM' : 'AM'}`;
}

export function formatTime(at: number, withSeconds = false): string {
  const text = formatMinutes(minuteOfDay(at));
  if (!withSeconds) return text;
  const seconds = String(wall(at).getUTCSeconds()).padStart(2, '0');
  return text.replace(NBSP, `:${seconds}${NBSP}`);
}

/** "12:30 – 2:30 PM", or "5:00 AM – 9:30 PM" when the halves of the day differ. */
export function formatRange(start: number, end: number): string {
  const [from, to] = [formatMinutes(start), formatMinutes(end)];
  const sameHalf = from.slice(-2) === to.slice(-2);
  return `${sameHalf ? from.slice(0, -3) : from} – ${to}`;
}

/** Hours of an instant range, in campus time. */
export function formatSpan(startsAt: number, endsAt: number): string {
  return formatRange(minuteOfDay(startsAt), minuteOfDay(endsAt));
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const ageInDays = (at: number, now: number) => Math.round((startOfDay(now) - startOfDay(at)) / DAY);

/** "Today, 21 December", "Yesterday, 20 December", then "18 December". */
export function formatDay(at: number, now: number): string {
  const date = wall(at);
  const day = `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
  const age = ageInDays(at, now);
  if (age === 0) return `Today, ${day}`;
  if (age === 1) return `Yesterday, ${day}`;
  if (age === -1) return `Tomorrow, ${day}`;
  return day;
}

/** "Today, 1:04 PM", "Yesterday, 8:12 PM", "Tomorrow, 8:00 AM", then "18 Dec, 6:02 PM". */
export function formatDayAndTime(at: number, now: number): string {
  const age = ageInDays(at, now);
  const date = wall(at);
  const day = age === 0 ? 'Today' : age === 1 ? 'Yesterday' : age === -1 ? 'Tomorrow' : `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]?.slice(0, 3)}`;
  return `${day}, ${formatTime(at)}`;
}

/** "1 h 25 min", "48 min". */
export function formatDuration(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (hours === 0) return `${rest}${NBSP}min`;
  return rest === 0 ? `${hours}${NBSP}h` : `${hours}${NBSP}h ${rest}${NBSP}min`;
}
