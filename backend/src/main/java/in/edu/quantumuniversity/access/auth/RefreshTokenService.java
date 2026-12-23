package in.edu.quantumuniversity.access.auth;

import in.edu.quantumuniversity.access.common.config.QaProperties;
import in.edu.quantumuniversity.access.common.crypto.Tokens;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Opaque rotating refresh tokens, stored as SHA-256 hashes; reuse revokes the whole family. */
@Service
public class RefreshTokenService {
    private final JdbcClient jdbc;
    private final Clock clock;
    private final QaProperties props;

    public RefreshTokenService(JdbcClient jdbc, Clock clock, QaProperties props) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.props = props;
    }

    public record Issued(UUID id, String token, Instant expiresAt) {}

    public record Rotation(UUID accountId, Issued next) {}

    @Transactional(propagation = Propagation.MANDATORY)
    public Issued issue(UUID accountId, UUID familyId) {
        byte[] raw = Tokens.randomBytes(32);
        Instant now = clock.instant();
        Instant exp = now.plus(props.refreshTtl());
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into refresh_session (id, account_id, token_hash, family_id, created_at, expires_at) values (?,?,?,?,?,?)")
                .params(id, accountId, Tokens.sha256(raw), familyId, Timestamp.from(now), Timestamp.from(exp))
                .update();
        return new Issued(id, Tokens.base64Url(raw), exp);
    }

    private record Row(UUID id, UUID accountId, UUID familyId, Instant expiresAt, Instant revokedAt) {}

    private static byte[] hashOf(String token) {
        if (token == null || token.length() != 43) {
            return null;
        }
        try {
            return Tokens.sha256(Tokens.fromBase64Url(token));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private Optional<Row> lockByToken(String token) {
        byte[] hash = hashOf(token);
        if (hash == null) {
            return Optional.empty();
        }
        return jdbc.sql("select id, account_id, family_id, expires_at, revoked_at from refresh_session where token_hash = ? for update")
                .param(hash)
                .query((rs, n) -> new Row(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                        rs.getTimestamp(4).toInstant(), rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant()))
                .optional();
    }

    /**
     * Rotates a refresh token. Returns empty when the token is unknown, expired or already used;
     * presenting an already-rotated token revokes its family (theft detection).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Rotation> rotate(String token) {
        Optional<Row> found = lockByToken(token);
        if (found.isEmpty()) {
            return Optional.empty();
        }
        Row row = found.get();
        Instant now = clock.instant();
        if (row.revokedAt() != null) {
            revokeFamily(row.familyId());
            return Optional.empty();
        }
        if (!row.expiresAt().isAfter(now)) {
            return Optional.empty();
        }
        Issued next = issue(row.accountId(), row.familyId());
        jdbc.sql("update refresh_session set revoked_at = ?, replaced_by = ? where id = ?")
                .params(Timestamp.from(now), next.id(), row.id())
                .update();
        return Optional.of(new Rotation(row.accountId(), next));
    }

    /** Revokes the family the token belongs to (logout). Unknown tokens are ignored. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void revokeFamilyOf(String token) {
        lockByToken(token).ifPresent(r -> revokeFamily(r.familyId()));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void revokeFamily(UUID familyId) {
        jdbc.sql("update refresh_session set revoked_at = ? where family_id = ? and revoked_at is null")
                .params(Timestamp.from(clock.instant()), familyId)
                .update();
    }

    /** Revokes every session of an account (password change/reset, deactivation). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void revokeAll(UUID accountId) {
        jdbc.sql("update refresh_session set revoked_at = ? where account_id = ? and revoked_at is null")
                .params(Timestamp.from(clock.instant()), accountId)
                .update();
    }

    @Scheduled(cron = "0 17 3 * * *", zone = "Asia/Kolkata")
    @Transactional
    public void cleanup() {
        jdbc.sql("""
                delete from refresh_session r where r.expires_at < ?
                and not exists (select 1 from refresh_session c where c.replaced_by = r.id and c.expires_at >= ?)
                """)
                .params(Timestamp.from(clock.instant().minus(props.refreshTtl())), Timestamp.from(clock.instant()))
                .update();
    }
}
