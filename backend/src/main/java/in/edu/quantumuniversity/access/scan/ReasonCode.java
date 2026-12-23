package in.edu.quantumuniversity.access.scan;

/** Decision dictionary (LLD p.16). */
public enum ReasonCode {
    OK,
    QR_INVALID,
    QR_EXPIRED,
    QR_REVOKED,
    STUDENT_INACTIVE,
    SERVICE_NOT_ASSIGNED,
    SERVICE_DISABLED,
    SESSION_CLOSED,
    LIMIT_REACHED,
    SCHEDULE_UNAVAILABLE;

    /** Whether the staff member may see who the student is for this outcome. */
    public boolean revealsIdentity() {
        return switch (this) {
            case QR_INVALID, QR_EXPIRED, QR_REVOKED -> false;
            default -> true;
        };
    }
}
