package in.edu.quantumuniversity.access.scan;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import in.edu.quantumuniversity.access.common.crypto.Tokens;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.json.Json;
import in.edu.quantumuniversity.access.qr.QrTokenService;
import in.edu.quantumuniversity.access.schedule.SessionResolver;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The only grant decision is the committed result of this transaction (LLD p.12-13).
 *
 * <pre>
 * BEGIN (READ COMMITTED)
 *   look up QR hash -> candidate student
 *   lock service FOR SHARE, then candidate + staff accounts FOR SHARE in UUID order; recheck staff
 *   reserve (staff_id, request_id); replay a committed attempt (fingerprint must match, else 409)
 *   now = clock after locks; recheck student, entitlement, token + epoch; resolve window
 *   INSERT quota_counter ... ON CONFLICT DO NOTHING; lock it FOR UPDATE
 *   recheck token and session at a fresh instant
 *   UPDATE quota_counter SET used_count = used_count + 1 WHERE ... AND (limit IS NULL OR used_count < limit) RETURNING
 *   persist scan_attempt + snapshot
 * COMMIT; only then return
 * </pre>
 */
@Service
public class VerificationService {
    private static final Logger security = LoggerFactory.getLogger("SECURITY");
    private static final Logger log = LoggerFactory.getLogger(VerificationService.class);
    private static final int MAX_ATTEMPTS = 3;

    private final JdbcClient jdbc;
    private final SessionResolver resolver;
    private final Json json;
    private final Clock clock;
    private final TransactionTemplate tx;

    public VerificationService(JdbcClient jdbc, SessionResolver resolver, Json json, Clock clock, PlatformTransactionManager tm) {
        this.jdbc = jdbc;
        this.resolver = resolver;
        this.json = json;
        this.clock = clock;
        this.tx = new TransactionTemplate(tm);
        this.tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        this.tx.setTimeout(10);
    }

    public ScanResult verify(AccountPrincipal staff, UUID requestId, UUID serviceId, String qrToken) {
        Optional<byte[]> tokenHash = QrTokenService.hashOf(qrToken);
        byte[] fingerprintInput = tokenHash.orElseGet(() -> Tokens.sha256((qrToken == null ? "" : qrToken).getBytes(StandardCharsets.UTF_8)));
        byte[] fingerprint = Tokens.sha256(Tokens.uuidBytes(serviceId), fingerprintInput);
        for (int attempt = 1; ; attempt++) {
            try {
                return tx.execute(status -> decide(staff, requestId, serviceId, tokenHash, fingerprint));
            } catch (TransientDataAccessException e) {
                if (attempt >= MAX_ATTEMPTS) {
                    throw e;
                }
                log.warn("Transient conflict on scan (attempt {}): {}", attempt, e.getClass().getSimpleName());
                try {
                    Thread.sleep(20L * attempt * attempt);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw e;
                }
            }
        }
    }

    /** expiresAt is null for a permanent code. */
    private record Token(UUID studentId, int epoch, Instant expiresAt) {
        boolean expiredAt(Instant t) {
            return expiresAt != null && !expiresAt.isAfter(t);
        }
    }

    private record Acct(UUID id, String role, String status, int authVersion) {}

    private record Student(String studentId, String name, int qrEpoch, boolean hasPhoto) {}

    private ScanResult decide(AccountPrincipal staff, UUID requestId, UUID serviceId, Optional<byte[]> tokenHash, byte[] fingerprint) {
        // 1. Candidate student from the token hash (no lock yet).
        Token token = tokenHash.flatMap(h -> jdbc.sql("select student_id, epoch, expires_at from qr_token where token_hash = ?")
                .param(h)
                .query((rs, n) -> new Token(rs.getObject(1, UUID.class), rs.getInt(2), rs.getTimestamp(3) == null ? null : rs.getTimestamp(3).toInstant()))
                .optional()).orElse(null);

        // 2. Service guard row FOR SHARE (admin pause/archive takes it exclusively).
        record Svc(String name, boolean active, boolean archived) {}
        Svc svc = jdbc.sql("select name, active, archived_at is not null from service where id = ? for share")
                .param(serviceId)
                .query((rs, n) -> new Svc(rs.getString(1), rs.getBoolean(2), rs.getBoolean(3)))
                .optional().orElse(null);
        if (svc == null) {
            throw forbidden(staff, serviceId);
        }

        // 3. Accounts FOR SHARE in UUID order; recheck the staff account.
        List<UUID> ids = new ArrayList<>();
        ids.add(staff.accountId());
        if (token != null && !token.studentId().equals(staff.accountId())) {
            ids.add(token.studentId());
        }
        ids.sort(UUID::compareTo);
        List<Acct> accts = jdbc.sql("select id, role, status, auth_version from account where id in (:ids) order by id for share")
                .param("ids", ids)
                .query((rs, n) -> new Acct(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getInt(4)))
                .list();
        Acct staffAcct = accts.stream().filter(a -> a.id().equals(staff.accountId())).findFirst().orElse(null);
        if (staffAcct == null || !"STAFF".equals(staffAcct.role()) || !"ACTIVE".equals(staffAcct.status())
                || staffAcct.authVersion() != staff.authVersion()) {
            security.info("scan rejected: staff session invalid staff={}", staff.accountId());
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Please log in again");
        }
        Instant scopeTime = clock.instant();
        boolean scoped = jdbc.sql("""
                select exists (select 1 from staff_entitlement where staff_id = ? and service_id = ? and enabled
                  and valid_from <= ? and (valid_to is null or valid_to > ?))
                """)
                .params(staff.accountId(), serviceId, Timestamp.from(scopeTime), Timestamp.from(scopeTime))
                .query(Boolean.class).single();
        if (!scoped) {
            throw forbidden(staff, serviceId);
        }

        // 4. Reserve the request identity; replay a committed decision.
        jdbc.sql("insert into scan_request (staff_id, request_id, fingerprint, created_at) values (?,?,?,?) on conflict do nothing")
                .params(staff.accountId(), requestId, fingerprint, Timestamp.from(scopeTime))
                .update();
        byte[] stored = jdbc.sql("select fingerprint from scan_request where staff_id = ? and request_id = ? for update")
                .params(staff.accountId(), requestId).query(byte[].class).single();
        if (!Arrays.equals(stored, fingerprint)) {
            throw ApiException.conflict("IDEMPOTENCY_CONFLICT", "This request ID was already used with different scan data");
        }
        Optional<String> previous = jdbc.sql("select result_snapshot::text from scan_attempt where staff_id = ? and request_id = ?")
                .params(staff.accountId(), requestId).query(String.class).optional();
        if (previous.isPresent()) {
            return json.read(previous.get(), ScanResult.class).asReplay();
        }

        // 5. Authoritative time after the locks.
        Instant now = clock.instant();
        Draft d = new Draft(requestId, staff.accountId(), serviceId, svc.name(), fingerprint);

        if (token == null) {
            return d.deny(ReasonCode.QR_INVALID, now);
        }
        if (token.expiredAt(now)) {
            return d.deny(ReasonCode.QR_EXPIRED, now);
        }
        Acct studentAcct = accts.stream().filter(a -> a.id().equals(token.studentId())).findFirst().orElse(null);
        Student student = jdbc.sql("select student_id, full_name, qr_epoch, photo_key is not null from student_profile where account_id = ?")
                .param(token.studentId())
                .query((rs, n) -> new Student(rs.getString(1), rs.getString(2), rs.getInt(3), rs.getBoolean(4)))
                .optional().orElse(null);
        if (studentAcct == null || student == null || student.qrEpoch() != token.epoch()) {
            return d.deny(ReasonCode.QR_REVOKED, now);
        }
        d.student = token.studentId();
        d.studentView = new ScanResult.StudentView(student.studentId(), student.name(), student.hasPhoto());
        if (!"ACTIVE".equals(studentAcct.status())) {
            return d.deny(ReasonCode.STUDENT_INACTIVE, now);
        }
        if (!svc.active() || svc.archived()) {
            return d.deny(ReasonCode.SERVICE_DISABLED, now);
        }
        boolean entitled = jdbc.sql("""
                select exists (select 1 from student_entitlement where student_id = ? and service_id = ? and enabled
                  and valid_from <= ? and (valid_to is null or valid_to > ?))
                """)
                .params(token.studentId(), serviceId, Timestamp.from(now), Timestamp.from(now))
                .query(Boolean.class).single();
        if (!entitled) {
            return d.deny(ReasonCode.SERVICE_NOT_ASSIGNED, now);
        }
        SessionResolver.Resolution res = resolver.resolve(serviceId, now);
        d.next = ref(res.next());
        d.previous = ref(res.previous());
        if (res.status() == SessionResolver.Status.UNAVAILABLE) {
            return d.deny(ReasonCode.SCHEDULE_UNAVAILABLE, now);
        }
        if (res.status() == SessionResolver.Status.CLOSED) {
            return d.deny(ReasonCode.SESSION_CLOSED, now);
        }
        SessionResolver.Instance active = res.active();
        SessionResolver.Window window = res.window();
        d.instance = active.id();
        d.sessionName = active.name();
        d.window = window.id();
        d.max = window.maxScans();

        // 6. Quota row: create if missing, then lock it.
        jdbc.sql("insert into quota_counter (student_id, window_id, used_count) values (?, ?, 0) on conflict do nothing")
                .params(token.studentId(), window.id()).update();
        record Counter(int used, Instant lastGranted) {}
        Counter counter = jdbc.sql("select used_count, last_granted_at from quota_counter where student_id = ? and window_id = ? for update")
                .params(token.studentId(), window.id())
                .query((rs, n) -> new Counter(rs.getInt(1), rs.getTimestamp(2) == null ? null : rs.getTimestamp(2).toInstant()))
                .single();

        // 7. Fresh decision time after the quota lock: never silently switch windows.
        Instant decisionTime = clock.instant();
        if (token.expiredAt(decisionTime)) {
            return d.deny(ReasonCode.QR_EXPIRED, decisionTime);
        }
        if (!decisionTime.isBefore(active.endsAt()) || decisionTime.isBefore(active.startsAt())) {
            d.instance = null;
            d.window = null;
            d.max = null;
            return d.deny(ReasonCode.SESSION_CLOSED, decisionTime);
        }

        // 8. Atomic conditional increment.
        Optional<Integer> usedAfter = jdbc.sql("""
                update quota_counter set used_count = used_count + 1, last_granted_at = :now
                where student_id = :student and window_id = :window
                  and (cast(:limit as integer) is null or used_count < :limit)
                returning used_count
                """)
                .param("now", Timestamp.from(decisionTime))
                .param("student", token.studentId())
                .param("window", window.id())
                .param("limit", window.maxScans())
                .query(Integer.class).optional();
        if (usedAfter.isEmpty()) {
            d.usage = new ScanResult.Usage(counter.used(), window.maxScans(), 0);
            d.usedAfter = counter.used();
            d.lastGranted = counter.lastGranted();
            return d.deny(ReasonCode.LIMIT_REACHED, decisionTime);
        }
        int used = usedAfter.get();
        d.usage = new ScanResult.Usage(used, window.maxScans(), window.maxScans() == null ? null : Math.max(0, window.maxScans() - used));
        d.usedAfter = used;
        d.lastGranted = decisionTime;
        return d.finish("GRANTED", ReasonCode.OK, decisionTime);
    }

    private static ScanResult.SessionRef ref(SessionResolver.Instance i) {
        return i == null ? null : new ScanResult.SessionRef(i.name(), i.startsAt(), i.endsAt());
    }

    private ApiException forbidden(AccountPrincipal staff, UUID serviceId) {
        security.info("scan rejected: STAFF_FORBIDDEN staff={} service={}", staff.accountId(), serviceId);
        return ApiException.forbidden("STAFF_FORBIDDEN", "You are not assigned to scan for this service");
    }

    /** Accumulates the attempt and persists it with its snapshot inside the same transaction. */
    private final class Draft {
        final UUID requestId;
        final UUID staffId;
        final UUID serviceId;
        final String serviceName;
        final byte[] fingerprint;
        UUID student;
        ScanResult.StudentView studentView;
        UUID instance;
        String sessionName;
        UUID window;
        Integer max;
        Integer usedAfter;
        ScanResult.Usage usage;
        Instant lastGranted;
        ScanResult.SessionRef next;
        ScanResult.SessionRef previous;

        Draft(UUID requestId, UUID staffId, UUID serviceId, String serviceName, byte[] fingerprint) {
            this.requestId = requestId;
            this.staffId = staffId;
            this.serviceId = serviceId;
            this.serviceName = serviceName;
            this.fingerprint = fingerprint;
        }

        ScanResult deny(ReasonCode reason, Instant at) {
            return finish("DENIED", reason, at);
        }

        ScanResult finish(String decision, ReasonCode reason, Instant at) {
            UUID scanId = UUID.randomUUID();
            ScanResult.StudentView shown = reason.revealsIdentity() ? studentView : null;
            ScanResult result = new ScanResult(scanId, decision, reason.name(), serviceId, serviceName, sessionName, at, shown,
                    usage, reason == ReasonCode.LIMIT_REACHED || reason == ReasonCode.OK ? lastGranted : null,
                    next, previous, false);
            jdbc.sql("""
                    insert into scan_attempt (id, staff_id, request_id, request_fingerprint, service_id, student_id,
                      session_instance_id, window_id, decision, reason_code, scanned_at, used_after, max_scans, result_snapshot)
                    values (?,?,?,?,?,?,?,?,?,?,?,?,?, cast(? as jsonb))
                    """)
                    .params(scanId, staffId, requestId, fingerprint, serviceId, student, instance, window, decision, reason.name(),
                            Timestamp.from(at), usedAfter, max, json.write(result))
                    .update();
            return result;
        }
    }
}
