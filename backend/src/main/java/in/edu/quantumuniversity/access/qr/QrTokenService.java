package in.edu.quantumuniversity.access.qr;

import in.edu.quantumuniversity.access.common.config.QaProperties;
import in.edu.quantumuniversity.access.common.crypto.Tokens;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.ratelimit.RateLimiter;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Universal student QR credential: "QA1:" + base64url(32 bytes). Each student has one permanent code, which
 * changes only when an administrator resets it (product decision 2026-12-23, replacing LLD p.11's 45-second
 * codes). The bytes are HMAC-SHA-256(qa.qr.secret, student, qr_epoch), so the same code can be shown again
 * without storing it: the database holds only its SHA-256. The code carries no personal data and does not
 * encode any service or allowance.
 */
@Service
public class QrTokenService {
    public static final String PREFIX = "QA1:";
    private static final Pattern FORMAT = Pattern.compile("^QA1:[A-Za-z0-9_-]{43}$");

    private static final byte[] PURPOSE = "quantum-access/student-qr/v1".getBytes(StandardCharsets.UTF_8);

    private final byte[] secret;
    private final JdbcClient jdbc;
    private final Clock clock;
    private final QaProperties props;
    private final RateLimiter limiter;

    public QrTokenService(JdbcClient jdbc, Clock clock, QaProperties props, RateLimiter limiter) {
        this.secret = (props.qr().secret() == null ? "" : props.qr().secret()).getBytes(StandardCharsets.UTF_8);
        if (secret.length < 32) {
            throw new IllegalStateException("qa.qr.secret must be at least 32 bytes");
        }
        this.jdbc = jdbc;
        this.clock = clock;
        this.props = props;
        this.limiter = limiter;
    }

    /** expiresAt is when the app should ask again (to pick up a reset), not the end of the code. */
    public record IssuedToken(String token, Instant expiresAt, Instant serverTime, long ttlSeconds) {}

    /** Parses a raw QR value; returns the SHA-256 lookup hash, or empty for anything malformed. */
    public static Optional<byte[]> hashOf(String raw) {
        if (raw == null || raw.length() != 47 || !FORMAT.matcher(raw).matches()) {
            return Optional.empty();
        }
        byte[] bytes;
        try {
            bytes = Tokens.fromBase64Url(raw.substring(PREFIX.length()));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
        return bytes.length == 32 ? Optional.of(Tokens.sha256(bytes)) : Optional.empty();
    }

    @Transactional
    public IssuedToken issue(UUID studentId) {
        QaProperties.RateLimit rl = props.rateLimit();
        if (!limiter.tryAcquire("qr:" + studentId, rl.qrPerStudent(), rl.qrWindow())) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "Too many code requests. Wait a moment.");
        }
        // Read the epoch under a shared lock so a concurrent revocation is ordered before or after issuance.
        Integer epoch = jdbc.sql("""
                select p.qr_epoch from student_profile p join account a on a.id = p.account_id
                where p.account_id = ? and a.status = 'ACTIVE' and not a.must_change_password for share of a
                """)
                .param(studentId).query(Integer.class).optional()
                .orElseThrow(() -> ApiException.forbidden("FORBIDDEN", "A code can't be issued for this account"));
        byte[] raw = Tokens.hmacSha256(secret, PURPOSE, Tokens.uuidBytes(studentId), ByteBuffer.allocate(4).putInt(epoch).array());
        Instant now = clock.instant();
        jdbc.sql("insert into qr_token (token_hash, student_id, epoch, issued_at, expires_at) values (?,?,?,?,null) on conflict do nothing")
                .params(Tokens.sha256(raw), studentId, epoch, Timestamp.from(now))
                .update();
        return new IssuedToken(PREFIX + Tokens.base64Url(raw), now.plus(props.qr().ttl()), now, props.qr().ttl().toSeconds());
    }

    /** Removes the short-lived codes issued before codes became permanent (those have no expiry). */
    @Scheduled(fixedDelay = 60_000)
    @Transactional
    public void cleanup() {
        jdbc.sql("delete from qr_token where expires_at < ?")
                .param(Timestamp.from(clock.instant().minus(props.qr().cleanupGrace())))
                .update();
    }
}
