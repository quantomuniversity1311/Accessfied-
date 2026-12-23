package in.edu.quantumuniversity.access.qr;

import in.edu.quantumuniversity.access.common.config.QaProperties;
import in.edu.quantumuniversity.access.common.crypto.Tokens;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.ratelimit.RateLimiter;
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
 * Universal student QR credential (LLD p.11): "QA1:" + base64url(32 random bytes). Only SHA-256 of the
 * random bytes is stored, with the student's current qr_epoch and a short expiry. The token carries no
 * personal data and does not encode any service or allowance.
 */
@Service
public class QrTokenService {
    public static final String PREFIX = "QA1:";
    private static final Pattern FORMAT = Pattern.compile("^QA1:[A-Za-z0-9_-]{43}$");

    private final JdbcClient jdbc;
    private final Clock clock;
    private final QaProperties props;
    private final RateLimiter limiter;

    public QrTokenService(JdbcClient jdbc, Clock clock, QaProperties props, RateLimiter limiter) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.props = props;
        this.limiter = limiter;
    }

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
        byte[] raw = Tokens.randomBytes(32);
        Instant now = clock.instant();
        Instant exp = now.plus(props.qr().ttl());
        jdbc.sql("insert into qr_token (token_hash, student_id, epoch, issued_at, expires_at) values (?,?,?,?,?)")
                .params(Tokens.sha256(raw), studentId, epoch, Timestamp.from(now), Timestamp.from(exp))
                .update();
        return new IssuedToken(PREFIX + Tokens.base64Url(raw), exp, now, props.qr().ttl().toSeconds());
    }

    /** Hashes are kept only for a short cleanup window after expiry (LLD p.18). */
    @Scheduled(fixedDelay = 60_000)
    @Transactional
    public void cleanup() {
        jdbc.sql("delete from qr_token where expires_at < ?")
                .param(Timestamp.from(clock.instant().minus(props.qr().cleanupGrace())))
                .update();
    }
}
