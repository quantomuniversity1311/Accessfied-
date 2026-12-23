/**
 * View models the screens draw from. They are mapped from the API's shapes in
 * src/api/mappers.ts; the server stays the only source of decisions, schedules and usage.
 */
export type Role = 'student' | 'staff';

/** Icons a service card may use. Chosen from the service's name; the API sends no icon. */
export type ServiceIcon = 'utensils' | 'bus' | 'parking' | 'door' | 'building';

export type SessionStatus = 'available' | 'used' | 'upcoming' | 'closed' | 'inactive';

export type PolicyMode = 'SESSION' | 'DAILY' | 'UNLIMITED';

/** Why a service assigned to a student can or can't be used at the moment. */
export type Availability = 'ACTIVE' | 'SERVICE_PAUSED' | 'ASSIGNMENT_DISABLED' | 'NOT_YET_VALID';

/** The signed-in person, from GET /me. */
export interface Account {
  accountId: string;
  role: Role;
  loginId: string;
  mustChangePassword: boolean;
  /** Student or staff ID as printed on the card. */
  id: string;
  name: string;
  email?: string;
  mobile?: string;
}

/** One dated session of a service. Times are epoch milliseconds. */
export interface SessionView {
  id: string;
  name: string;
  startsAt: number;
  endsAt: number;
  status: SessionStatus;
  /** Students only: granted scans in this session's quota window. */
  used?: number;
  /** Undefined means no limit. */
  max?: number;
  remaining?: number;
  lastGrantedAt?: number;
}

export interface ServiceView {
  id: string;
  code: string;
  name: string;
  icon: ServiceIcon;
  mode?: PolicyMode;
  availability: Availability;
  /** False when paused, disabled on the account, or not valid yet. */
  active: boolean;
  /** State of the whole service right now. */
  status: SessionStatus;
  /** Today's sessions, in campus time. */
  sessions: SessionView[];
  current?: SessionView;
  /** The next session to open, which may be tomorrow. */
  next?: SessionView;
  validFrom?: number;
  /** Staff only: own decisions today at this service. */
  grantedToday?: number;
  deniedToday?: number;
}

export interface ScanRecord {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  granted: boolean;
  reasonCode: string;
  /** Plain words for a denial, such as "Already used". */
  reasonText?: string;
  serviceId: string;
  serviceName: string;
  sessionName?: string;
  /** Missing when the code did not belong to anyone. */
  studentId?: string;
  studentName?: string;
  usedAfter?: number;
  maxScans?: number;
}

/**
 * The scanner's verdict. "unknown" means no decision reached the phone: it is never a grant,
 * and the only way on is to retry with the same request ID.
 */
export type Outcome = 'granted' | 'denied' | 'unknown';

export interface VerificationResult {
  outcome: Outcome;
  reasonCode?: string;
  /** The verdict in two or three words, read at a glance. */
  headline: string;
  /** What the staff member should do. */
  reason: string;
  scanId?: string;
  /** Only when the server validated the code and the decision may reveal identity. */
  student?: { id: string; name: string; hasPhoto: boolean };
  serviceName: string;
  sessionName?: string;
  at: number;
  usage?: { used: number; max?: number; remaining?: number };
  lastGrantedAt?: number;
  nextSession?: { name: string; startsAt: number; endsAt: number };
  /** The server returned a decision it had already made for this request ID. */
  replayed: boolean;
  /** False when no answer reached the phone: the only way on is a retry with the same request ID. */
  decided: boolean;
}
