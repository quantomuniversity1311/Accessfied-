package in.edu.quantumuniversity.access.support;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import in.edu.quantumuniversity.access.auth.Role;
import in.edu.quantumuniversity.access.qr.QrTokenService;
import in.edu.quantumuniversity.access.schedule.Materializer;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Test data builders. All people are fictional. */
@Component
public class Fixtures {
    public static final String PASSWORD = "password123";

    private final JdbcClient jdbc;
    private final PasswordEncoder encoder;
    private final Materializer materializer;
    private final QrTokenService qr;
    private final TransactionTemplate tx;
    private final Clock clock;
    private String passwordHash;

    public Fixtures(JdbcClient jdbc, PasswordEncoder encoder, Materializer materializer, QrTokenService qr,
                    TransactionTemplate tx, Clock clock) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.materializer = materializer;
        this.qr = qr;
        this.tx = tx;
        this.clock = clock;
    }

    public record Rule(String name, String start, String end, Integer limit) {}

    public record Person(UUID id, String loginId, Role role, int authVersion) {
        public AccountPrincipal principal() {
            return new AccountPrincipal(id, role, loginId.toLowerCase(), authVersion, false);
        }
    }

    public void truncateAll() {
        jdbc.sql("""
                truncate audit_event, import_job, scan_attempt, scan_request, quota_counter, quota_window, session_instance,
                  service_day, session_rule, policy_revision, qr_token, refresh_session, staff_entitlement, student_entitlement,
                  staff_profile, student_profile, service, account cascade
                """).update();
    }

    private String hash() {
        if (passwordHash == null) passwordHash = encoder.encode(PASSWORD);
        return passwordHash;
    }

    private UUID account(String login, Role role, String status, boolean mustChange) {
        UUID id = UUID.randomUUID();
        Instant now = clock.instant();
        jdbc.sql("insert into account (id, login_id, role, password_hash, status, must_change_password, created_at, updated_at) values (?,?,?,?,?,?,?,?)")
                .params(id, login.trim().toLowerCase(), role.name(), hash(), status, mustChange, Timestamp.from(now), Timestamp.from(now)).update();
        return id;
    }

    public Person admin(String login) {
        return new Person(account(login, Role.ADMIN, "ACTIVE", false), login, Role.ADMIN, 0);
    }

    public Person student(String studentId) {
        return student(studentId, "Test Student " + studentId, "ACTIVE");
    }

    public Person student(String studentId, String name, String status) {
        UUID id = account(studentId, Role.STUDENT, status, false);
        jdbc.sql("insert into student_profile (account_id, student_id, full_name) values (?,?,?)").params(id, studentId, name).update();
        return new Person(id, studentId, Role.STUDENT, 0);
    }

    public Person staff(String staffId) {
        UUID id = account(staffId, Role.STAFF, "ACTIVE", false);
        jdbc.sql("insert into staff_profile (account_id, staff_id, full_name) values (?,?,?)").params(id, staffId, "Test Staff " + staffId).update();
        return new Person(id, staffId, Role.STAFF, 0);
    }

    public UUID service(String code) {
        UUID id = UUID.randomUUID();
        Instant now = clock.instant();
        jdbc.sql("insert into service (id, code, name, active, created_at, updated_at) values (?,?,?,true,?,?)")
                .params(id, code, code.substring(0, 1) + code.substring(1).toLowerCase(), Timestamp.from(now), Timestamp.from(now)).update();
        return id;
    }

    /** Inserts an already-published revision (bypassing the future-date rule, for test setup) on every weekday. */
    public UUID publishedRevision(UUID serviceId, LocalDate effective, String mode, Integer dailyLimit, List<Rule> rules) {
        UUID admin = jdbc.sql("select id from account where role = 'ADMIN' limit 1").query(UUID.class).optional()
                .orElseGet(() -> admin("setup-admin-" + UUID.randomUUID().toString().substring(0, 8)).id());
        int no = jdbc.sql("select coalesce(max(revision_no), 0) + 1 from policy_revision where service_id = ?").param(serviceId).query(Integer.class).single();
        UUID rev = UUID.randomUUID();
        jdbc.sql("insert into policy_revision (id, service_id, revision_no, effective_date, mode, daily_limit, status, created_by, created_at) values (?,?,?,?,?,?,'DRAFT',?,?)")
                .params(rev, serviceId, no, Date.valueOf(effective), mode, dailyLimit, admin, Timestamp.from(clock.instant())).update();
        for (int wd = 1; wd <= 7; wd++) {
            for (Rule r : rules) {
                LocalTime s = LocalTime.parse(r.start());
                LocalTime e = LocalTime.parse(r.end());
                jdbc.sql("insert into session_rule (id, revision_id, name, weekday, start_local, end_local, end_next_day, session_limit) values (?,?,?,?,?,?,?,?)")
                        .params(UUID.randomUUID(), rev, r.name(), wd, s, e, !e.isAfter(s), r.limit()).update();
            }
        }
        jdbc.sql("update policy_revision set status = 'PUBLISHED', published_at = ? where id = ?").params(Timestamp.from(clock.instant()), rev).update();
        return rev;
    }

    public void materialize(UUID serviceId) {
        tx.executeWithoutResult(s -> {
            jdbc.sql("select id from service where id = ? for update").param(serviceId).query(UUID.class).single();
            materializer.materialize(serviceId);
        });
    }

    /** The LLD's illustrative Mess schedule (SESSION, max 1 each). */
    public UUID mess(LocalDate effective) {
        UUID mess = service("MESS");
        publishedRevision(mess, effective, "SESSION", null, List.of(
                new Rule("Breakfast", "08:00", "09:30", 1),
                new Rule("Lunch", "12:30", "14:30", 1),
                new Rule("Dinner", "19:30", "21:30", 1)));
        materialize(mess);
        return mess;
    }

    public void entitleStudent(Person student, UUID serviceId) {
        entitle("student_entitlement", "student_id", student.id(), serviceId, true, clock.instant().minusSeconds(86400 * 365L), null);
    }

    public void entitleStaff(Person staff, UUID serviceId) {
        entitle("staff_entitlement", "staff_id", staff.id(), serviceId, true, clock.instant().minusSeconds(86400 * 365L), null);
    }

    public void entitle(String table, String col, UUID account, UUID service, boolean enabled, Instant from, Instant to) {
        jdbc.sql("insert into " + table + " (id, " + col + ", service_id, enabled, valid_from, valid_to, created_at, updated_at) values (?,?,?,?,?,?,?,?) "
                        + "on conflict (" + col + ", service_id) do update set enabled = excluded.enabled, valid_from = excluded.valid_from, valid_to = excluded.valid_to")
                .params(UUID.randomUUID(), account, service, enabled, Timestamp.from(from), to == null ? null : Timestamp.from(to),
                        Timestamp.from(clock.instant()), Timestamp.from(clock.instant()))
                .update();
    }

    public String qr(Person student) {
        return qr.issue(student.id()).token();
    }

    public int used(Person student) {
        return jdbc.sql("select coalesce(sum(used_count), 0) from quota_counter where student_id = ?").param(student.id()).query(Integer.class).single();
    }

    public long count(String table) {
        return jdbc.sql("select count(*) from " + table).query(Long.class).single();
    }

    public JdbcClient jdbc() {
        return jdbc;
    }
}
