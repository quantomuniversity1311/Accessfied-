/** All display times are campus time (Asia/Kolkata); the API sends UTC instants. */
export const CAMPUS_TZ = "Asia/Kolkata";

const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: CAMPUS_TZ, hour: "numeric", minute: "2-digit", hour12: true });
const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: CAMPUS_TZ, day: "numeric", month: "short", year: "numeric" });
const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: CAMPUS_TZ, weekday: "short", day: "numeric", month: "short" });
const isoDateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: CAMPUS_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Parses an ISO string; null for missing or invalid input (formatting never throws). */
function parse(iso: string | undefined | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatTime(iso: string | undefined | null): string {
  const d = parse(iso);
  return d ? timeFmt.format(d).replace(/\s?(am|pm)$/i, (m) => m.toUpperCase()) : "";
}
export function formatDate(iso: string | undefined | null): string {
  const d = parse(iso);
  return d ? dateFmt.format(d) : "";
}
export function formatDay(iso: string | undefined | null): string {
  const d = parse(iso);
  return d ? dayFmt.format(d) : "";
}
export function formatDateTime(iso: string | undefined | null): string {
  return iso ? `${formatDate(iso)}, ${formatTime(iso)}` : "";
}
/** Campus calendar date (YYYY-MM-DD) of an instant. */
export function campusDate(at: Date = new Date()): string {
  return isoDateFmt.format(at);
}

/**
 * Server clock offset: device clocks are never trusted for decisions, but the QR countdown and
 * session timers are rendered against server time.
 */
export function clockOffsetMs(serverTimeIso: string, receivedAt: number = Date.now()): number {
  return new Date(serverTimeIso).getTime() - receivedAt;
}
