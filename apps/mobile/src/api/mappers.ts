import { reasonCopy, UNKNOWN_OUTCOME, STAFF_FORBIDDEN, type MeView, type ScanResult, type ScanRow, type ServiceStatus, type SessionStatus as ApiSession } from '@quantum-access/api-client';
import type { Account, Availability, PolicyMode, ScanRecord, ServiceIcon, ServiceView, SessionStatus, SessionView, VerificationResult } from '@/types';
import { startOfDay, toMs } from '@/utils/time';

/** The role decides the route group. Admin accounts have no place in this app. */
export function toAccount(me: MeView): Account | null {
  const role = me.role === 'STUDENT' ? 'student' : me.role === 'STAFF' ? 'staff' : null;
  if (!role || !me.accountId) return null;
  return {
    accountId: me.accountId,
    role,
    loginId: me.loginId ?? '',
    mustChangePassword: me.mustChangePassword === true,
    id: me.profile?.id ?? me.loginId ?? '',
    name: me.profile?.fullName ?? me.loginId ?? '',
    email: me.profile?.email || undefined,
    mobile: me.profile?.mobile || undefined,
  };
}

/** A plain picture for a card. Names are free text, so anything unrecognised gets a door. */
export function iconFor(name: string, code = ''): ServiceIcon {
  const text = `${name} ${code}`.toLowerCase();
  if (/mess|food|meal|dining|canteen|cafe|kitchen/.test(text)) return 'utensils';
  if (/hostel|residen|dorm|building|block/.test(text)) return 'building';
  if (/bus|transport|shuttle/.test(text)) return 'bus';
  if (/parking/.test(text)) return 'parking';
  return 'door';
}

const STATES: Record<string, SessionStatus> = { OPEN: 'available', USED: 'used', UPCOMING: 'upcoming', CLOSED: 'closed' };

export function toSession(session: ApiSession, inactive = false): SessionView {
  return {
    id: session.instanceId ?? '',
    name: session.name ?? '',
    startsAt: toMs(session.startsAt) ?? 0,
    endsAt: toMs(session.endsAt) ?? 0,
    status: inactive ? 'inactive' : (STATES[session.state ?? ''] ?? 'closed'),
    used: session.used ?? undefined,
    max: session.max ?? undefined,
    remaining: session.remaining ?? undefined,
    lastGrantedAt: toMs(session.lastGrantedAt),
  };
}

const AVAILABILITY = new Set<Availability>(['ACTIVE', 'SERVICE_PAUSED', 'ASSIGNMENT_DISABLED', 'NOT_YET_VALID']);

export function toServiceView(service: ServiceStatus, now: number): ServiceView {
  const availability: Availability = AVAILABILITY.has(service.availability as Availability) ? (service.availability as Availability) : 'SERVICE_PAUSED';
  const active = availability === 'ACTIVE';
  const sessions = (service.today ?? []).map((item) => toSession(item, !active));
  const find = (item?: ApiSession) => (item ? (sessions.find((session) => session.id === item.instanceId) ?? toSession(item, !active)) : undefined);
  const current = find(service.current);
  const next = find(service.next);
  const nextIsToday = next !== undefined && startOfDay(next.startsAt) === startOfDay(now);
  const status: SessionStatus = !active ? 'inactive' : current ? current.status : nextIsToday ? 'upcoming' : 'closed';
  return {
    id: service.id ?? '',
    code: service.code ?? '',
    name: service.name ?? '',
    icon: iconFor(service.name ?? '', service.code),
    mode: service.mode as PolicyMode | undefined,
    availability,
    active,
    status,
    sessions,
    current,
    next,
    validFrom: toMs(service.validFrom),
    grantedToday: service.grantedToday ?? undefined,
    deniedToday: service.deniedToday ?? undefined,
  };
}

export function toScanRecord(row: ScanRow): ScanRecord {
  const granted = row.decision === 'GRANTED';
  return {
    id: row.id ?? '',
    at: toMs(row.scannedAt) ?? 0,
    granted,
    reasonCode: row.reasonCode ?? '',
    reasonText: granted ? undefined : reasonCopy(row.reasonCode).title,
    serviceId: row.serviceId ?? '',
    serviceName: row.serviceName ?? '',
    sessionName: row.sessionName ?? undefined,
    studentId: row.studentId ?? undefined,
    studentName: row.studentName ?? undefined,
    usedAfter: row.usedAfter ?? undefined,
    maxScans: row.maxScans ?? undefined,
  };
}

/**
 * The verdict for a committed decision. The tone comes from the decision dictionary, and the
 * student is shown only when the server sent one for a code it validated.
 */
export function toVerdict(result: ScanResult, serviceName: string): VerificationResult {
  const copy = reasonCopy(result.reasonCode);
  const granted = result.decision === 'GRANTED' && result.reasonCode === 'OK';
  // Anything other than an explicit grant is treated as no entry, whatever the copy says.
  const outcome = granted ? 'granted' : copy.tone === 'unknown' ? 'unknown' : 'denied';
  const next = result.nextSession;
  return {
    outcome,
    reasonCode: result.reasonCode,
    headline: granted ? 'Access granted' : copy.title,
    reason: copy.action,
    scanId: result.scanId,
    student: copy.revealsIdentity && result.student?.id ? { id: result.student.id, name: result.student.name ?? result.student.id, hasPhoto: result.student.hasPhoto === true } : undefined,
    serviceName: result.service ?? serviceName,
    sessionName: result.session ?? undefined,
    at: toMs(result.scannedAt) ?? Date.now(),
    usage: result.usage ? { used: result.usage.used ?? 0, max: result.usage.max ?? undefined, remaining: result.usage.remaining ?? undefined } : undefined,
    lastGrantedAt: toMs(result.lastGrantedAt),
    nextSession: next?.name ? { name: next.name, startsAt: toMs(next.startsAt) ?? 0, endsAt: toMs(next.endsAt) ?? 0 } : undefined,
    replayed: result.replayed === true,
    decided: true,
  };
}

/** No answer reached the phone: never a grant. Retrying sends the same request ID. */
export function unknownVerdict(serviceName: string, at: number, detail?: string): VerificationResult {
  return {
    outcome: 'unknown',
    headline: UNKNOWN_OUTCOME.title,
    reason: detail ?? UNKNOWN_OUTCOME.action,
    serviceName,
    at,
    replayed: false,
    decided: false,
  };
}

/** The server refused the scan because this staff member may not scan for the service. */
export function forbiddenVerdict(serviceName: string, at: number): VerificationResult {
  return { outcome: 'denied', headline: STAFF_FORBIDDEN.title, reason: STAFF_FORBIDDEN.action, serviceName, at, replayed: false, decided: true };
}
