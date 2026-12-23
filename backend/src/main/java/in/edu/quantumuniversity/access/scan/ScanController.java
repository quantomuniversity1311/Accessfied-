package in.edu.quantumuniversity.access.scan;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.web.NoStore;
import in.edu.quantumuniversity.access.student.PhotoStorage;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/scans")
@Tag(name = "Staff: verification")
public class ScanController {
    private static final Duration PHOTO_WINDOW = Duration.ofMinutes(10);
    private final VerificationService verification;
    private final JdbcClient jdbc;
    private final PhotoStorage photos;
    private final Clock clock;

    public ScanController(VerificationService verification, JdbcClient jdbc, PhotoStorage photos, Clock clock) {
        this.verification = verification;
        this.jdbc = jdbc;
        this.photos = photos;
        this.clock = clock;
    }

    /** Only serviceId and the raw token are accepted: identity, session and time come from the server. */
    public record VerifyRequest(@NotNull UUID serviceId, @NotNull @Size(max = 256) String qrToken) {}

    @PostMapping("/verify")
    @Operation(summary = "Verify a student QR for a service; returns the committed decision (idempotent by Idempotency-Key)")
    public ResponseEntity<ScanResult> verify(@AuthenticationPrincipal AccountPrincipal principal,
                                             @RequestHeader("Idempotency-Key") String idempotencyKey,
                                             @Valid @RequestBody VerifyRequest body) {
        UUID requestId;
        try {
            requestId = UUID.fromString(idempotencyKey);
            if (!requestId.toString().equalsIgnoreCase(idempotencyKey.trim())) throw new IllegalArgumentException();
        } catch (IllegalArgumentException e) {
            throw ApiException.validation("Invalid input", java.util.Map.of("Idempotency-Key", "Must be a UUID"));
        }
        ScanResult result = verification.verify(principal, requestId, body.serviceId(), body.qrToken());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }

    /**
     * Scoped photo delivery for identity comparison: only the staff member who performed the scan,
     * only shortly after it, and only when the decision revealed the student's identity.
     */
    @GetMapping("/{scanId}/student-photo")
    public ResponseEntity<byte[]> photo(@AuthenticationPrincipal AccountPrincipal principal, @PathVariable UUID scanId) {
        String key = jdbc.sql("""
                select p.photo_key from scan_attempt a join student_profile p on p.account_id = a.student_id
                where a.id = ? and a.staff_id = ? and a.scanned_at > ?
                  and p.photo_key is not null and a.reason_code not in ('QR_INVALID', 'QR_EXPIRED', 'QR_REVOKED')
                """)
                .params(scanId, principal.accountId(), Timestamp.from(clock.instant().minus(PHOTO_WINDOW)))
                .query(String.class).optional().orElse(null);
        PhotoStorage.Photo photo = photos.load(key).orElseThrow(() -> ApiException.notFound("Photo"));
        return NoStore.image(photo.bytes(), photo.contentType());
    }
}
