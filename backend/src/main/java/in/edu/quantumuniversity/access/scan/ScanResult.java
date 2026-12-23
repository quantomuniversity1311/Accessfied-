package in.edu.quantumuniversity.access.scan;

import java.time.Instant;
import java.util.UUID;

/**
 * Committed scan decision. Business denials are HTTP 200 with decision DENIED. student is null unless the
 * token was validated; usage is null if the student or window could not be resolved (LLD p.16).
 */
public record ScanResult(
        UUID scanId,
        String decision,
        String reasonCode,
        UUID serviceId,
        String service,
        String session,
        Instant scannedAt,
        StudentView student,
        Usage usage,
        Instant lastGrantedAt,
        SessionRef nextSession,
        SessionRef previousSession,
        boolean replayed) {

    public record StudentView(String id, String name, boolean hasPhoto) {}

    public record Usage(int used, Integer max, Integer remaining) {}

    public record SessionRef(String name, Instant startsAt, Instant endsAt) {}

    public ScanResult asReplay() {
        return new ScanResult(scanId, decision, reasonCode, serviceId, service, session, scannedAt, student, usage,
                lastGrantedAt, nextSession, previousSession, true);
    }
}
