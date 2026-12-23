/**
 * Decision dictionary (LLD p.16). Tone drives the scanner colour: green grant, red denial,
 * amber for "no decision / configuration problem".
 */
export type ReasonCode =
  | "OK"
  | "QR_INVALID"
  | "QR_EXPIRED"
  | "QR_REVOKED"
  | "STUDENT_INACTIVE"
  | "SERVICE_NOT_ASSIGNED"
  | "SERVICE_DISABLED"
  | "SESSION_CLOSED"
  | "LIMIT_REACHED"
  | "SCHEDULE_UNAVAILABLE";

export type Tone = "granted" | "denied" | "unknown";

export interface ReasonCopy {
  tone: Tone;
  title: string;
  /** Instruction for the staff member at the counter. */
  action: string;
  /** Whether identity may be shown (never for unvalidated codes). */
  revealsIdentity: boolean;
}

export const REASONS: Record<ReasonCode, ReasonCopy> = {
  OK: { tone: "granted", title: "Access granted", action: "Allow entry.", revealsIdentity: true },
  QR_INVALID: { tone: "denied", title: "Code not recognised", action: "Ask the student to open their QR in the app and try again.", revealsIdentity: false },
  QR_EXPIRED: { tone: "denied", title: "Code expired", action: "Ask the student to refresh their QR code.", revealsIdentity: false },
  QR_REVOKED: { tone: "denied", title: "Code no longer valid", action: "This code was replaced. Ask the student to open the current one in their app.", revealsIdentity: false },
  STUDENT_INACTIVE: { tone: "denied", title: "Student account inactive", action: "This student can't use the service. Refer them to the administration office.", revealsIdentity: true },
  SERVICE_NOT_ASSIGNED: { tone: "denied", title: "Not assigned to this service", action: "This student can't use the service. Refer them to the administration office.", revealsIdentity: true },
  SERVICE_DISABLED: { tone: "denied", title: "Service unavailable", action: "The service is currently paused.", revealsIdentity: true },
  SESSION_CLOSED: { tone: "denied", title: "No session open now", action: "Access opens at the next session.", revealsIdentity: true },
  LIMIT_REACHED: { tone: "denied", title: "Already used", action: "The limit for this session has been reached.", revealsIdentity: true },
  SCHEDULE_UNAVAILABLE: { tone: "unknown", title: "Schedule not configured", action: "No access. Contact the administrator about this service's schedule.", revealsIdentity: true },
};

export function reasonCopy(code: string | undefined): ReasonCopy {
  return (code && (REASONS as Record<string, ReasonCopy>)[code]) || {
    tone: "unknown",
    title: "Unrecognised result",
    action: "Do not allow entry. Try again.",
    revealsIdentity: false,
  };
}

export const UNKNOWN_OUTCOME: ReasonCopy = {
  tone: "unknown",
  title: "Result unknown",
  action: "No decision was received. Retry — this is not a grant.",
  revealsIdentity: false,
};

export const STAFF_FORBIDDEN: ReasonCopy = {
  tone: "denied",
  title: "Not authorised for this service",
  action: "You aren't assigned to this service. Choose another service or contact the administrator.",
  revealsIdentity: false,
};
