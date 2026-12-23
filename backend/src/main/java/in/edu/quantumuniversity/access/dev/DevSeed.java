package in.edu.quantumuniversity.access.dev;

import in.edu.quantumuniversity.access.auth.Account;
import in.edu.quantumuniversity.access.auth.AccountRepository;
import in.edu.quantumuniversity.access.auth.AccountStatus;
import in.edu.quantumuniversity.access.auth.Role;
import in.edu.quantumuniversity.access.common.time.Campus;
import in.edu.quantumuniversity.access.schedule.Materializer;
import in.edu.quantumuniversity.access.student.PhotoStorage;
import java.io.IOException;
import java.io.InputStream;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * DEVELOPMENT-ONLY demo data (profile "dev-seed"). Every person is fictional. Runs once on an empty
 * database. Demo revisions are inserted as already effective so the demo works today; real revisions
 * must go through draft -> publish, which only accepts future effective dates.
 */
@Component
@Profile("dev-seed")
@Order(50)
public class DevSeed implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DevSeed.class);

    public static final String ADMIN_PASSWORD = "admin12345";
    public static final String STUDENT_PASSWORD = "student123";
    public static final String STAFF_PASSWORD = "staff1234";

    private final JdbcClient jdbc;
    private final AccountRepository accounts;
    private final PasswordEncoder encoder;
    private final Materializer materializer;
    private final PhotoStorage photos;
    private final Clock clock;

    public DevSeed(JdbcClient jdbc, AccountRepository accounts, PasswordEncoder encoder, Materializer materializer,
                   PhotoStorage photos, Clock clock) {
        this.jdbc = jdbc;
        this.accounts = accounts;
        this.encoder = encoder;
        this.materializer = materializer;
        this.photos = photos;
        this.clock = clock;
    }

    record Rule(String name, String start, String end, Integer limit) {}

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (accounts.count() > 0) {
            log.info("Dev seed skipped: database is not empty");
            return;
        }
        log.warn("Seeding FICTIONAL development data (profile dev-seed). Never enable this profile in production.");
        Instant now = clock.instant();
        UUID admin = account("admin", Role.ADMIN, ADMIN_PASSWORD, AccountStatus.ACTIVE, now);

        Map<String, UUID> svc = new LinkedHashMap<>();
        svc.put("MESS", service("MESS", "Mess", now));
        svc.put("TRANSPORT", service("TRANSPORT", "Transport", now));
        svc.put("PARKING", service("PARKING", "Parking", now));
        svc.put("HOSTEL", service("HOSTEL", "Hostel access", now));

        LocalDate effective = Campus.today(clock).minusDays(7);
        revision(svc.get("MESS"), admin, effective, "SESSION", null, List.of(
                new Rule("Breakfast", "08:00", "09:30", 1), new Rule("Lunch", "12:30", "14:30", 1),
                new Rule("Snacks", "17:00", "18:00", 1), new Rule("Dinner", "19:30", "21:30", 1)), now);
        revision(svc.get("TRANSPORT"), admin, effective, "SESSION", null, List.of(
                new Rule("Morning trip", "07:00", "09:00", 1), new Rule("Evening trip", "16:30", "18:30", 1)), now);
        revision(svc.get("PARKING"), admin, effective, "DAILY", 4, List.of(new Rule("Day parking", "07:00", "21:00", null)), now);
        revision(svc.get("HOSTEL"), admin, effective, "UNLIMITED", null, List.of(
                new Rule("Day access", "05:00", "21:30", null), new Rule("Late entry", "21:30", "01:00", null)), now);

        UUID aarav = student("QU24-0187", "Aarav Sharma", "aarav.sharma@example.edu", AccountStatus.ACTIVE, "aarav.png", now);
        UUID ananya = student("QU24-0312", "Ananya Verma", "ananya.verma@example.edu", AccountStatus.ACTIVE, "ananya.png", now);
        UUID kabir = student("QU25-0046", "Kabir Khan", null, AccountStatus.ACTIVE, "kabir.png", now);
        UUID ishita = student("QU23-0921", "Ishita Negi", null, AccountStatus.INACTIVE, "ishita.png", now);
        UUID rohan = student("QU24-0555", "Rohan Bisht", null, AccountStatus.ACTIVE, "rohan.png", now);
        UUID meera = student("QU25-0208", "Meera Joshi", null, AccountStatus.ACTIVE, "meera.png", now);
        UUID zero = student("00012345", "Demo Zero Student", null, AccountStatus.ACTIVE, null, now);

        entitle("student_entitlement", "student_id", aarav, svc.get("MESS"), true, now);
        entitle("student_entitlement", "student_id", aarav, svc.get("TRANSPORT"), true, now);
        entitle("student_entitlement", "student_id", aarav, svc.get("HOSTEL"), true, now);
        entitle("student_entitlement", "student_id", aarav, svc.get("PARKING"), false, now);
        entitle("student_entitlement", "student_id", ananya, svc.get("MESS"), true, now);
        entitle("student_entitlement", "student_id", ananya, svc.get("HOSTEL"), true, now);
        entitle("student_entitlement", "student_id", kabir, svc.get("TRANSPORT"), true, now);
        entitle("student_entitlement", "student_id", kabir, svc.get("PARKING"), true, now);
        entitle("student_entitlement", "student_id", ishita, svc.get("MESS"), true, now);
        entitle("student_entitlement", "student_id", rohan, svc.get("MESS"), true, now);
        entitle("student_entitlement", "student_id", meera, svc.get("MESS"), true, now);
        entitle("student_entitlement", "student_id", zero, svc.get("MESS"), true, now);

        UUID suresh = staff("QS-0412", "Suresh Panwar", "suresh.panwar@example.edu", now);
        UUID neelam = staff("QS-0388", "Neelam Thapa", null, now);
        entitle("staff_entitlement", "staff_id", suresh, svc.get("MESS"), true, now);
        entitle("staff_entitlement", "staff_id", suresh, svc.get("HOSTEL"), true, now);
        entitle("staff_entitlement", "staff_id", neelam, svc.get("TRANSPORT"), true, now);
        entitle("staff_entitlement", "staff_id", neelam, svc.get("PARKING"), true, now);

        svc.values().forEach(materializer::materialize);
        // Passwords are never logged, not even fictional ones: see docs/operations.md for the dev logins.
        log.warn("Dev seed complete: fictional accounts admin, QU24-0187 (student), QS-0412 (staff)");
    }

    private UUID account(String login, Role role, String password, AccountStatus status, Instant now) {
        UUID id = UUID.randomUUID();
        accounts.saveAndFlush(new Account(id, login, role, encoder.encode(password), status, false, now));
        return id;
    }

    private UUID service(String code, String name, Instant now) {
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into service (id, code, name, active, created_at, updated_at) values (?,?,?,true,?,?)")
                .params(id, code, name, Timestamp.from(now), Timestamp.from(now)).update();
        return id;
    }

    private void revision(UUID serviceId, UUID admin, LocalDate effective, String mode, Integer daily, List<Rule> rules, Instant now) {
        UUID rev = UUID.randomUUID();
        // Rules are inserted while the revision is DRAFT (published rules are immutable), then it is published.
        jdbc.sql("insert into policy_revision (id, service_id, revision_no, effective_date, mode, daily_limit, status, created_by, created_at) values (?,?,1,?,?,?,'DRAFT',?,?)")
                .params(rev, serviceId, Date.valueOf(effective), mode, daily, admin, Timestamp.from(now)).update();
        for (int weekday = 1; weekday <= 7; weekday++) {
            for (Rule r : rules) {
                LocalTime s = LocalTime.parse(r.start());
                LocalTime e = LocalTime.parse(r.end());
                jdbc.sql("insert into session_rule (id, revision_id, name, weekday, start_local, end_local, end_next_day, session_limit) values (?,?,?,?,?,?,?,?)")
                        .params(UUID.randomUUID(), rev, r.name(), weekday, s, e, !e.isAfter(s), r.limit()).update();
            }
        }
        jdbc.sql("update policy_revision set status = 'PUBLISHED', published_at = ? where id = ?").params(Timestamp.from(now), rev).update();
    }

    private UUID student(String sid, String name, String email, AccountStatus status, String photo, Instant now) {
        UUID id = account(sid, Role.STUDENT, STUDENT_PASSWORD, status, now);
        String key = photo == null ? null : storePhoto(photo);
        jdbc.sql("insert into student_profile (account_id, student_id, full_name, email, photo_key) values (?,?,?,?,?)")
                .params(id, sid, name, email, key).update();
        return id;
    }

    private UUID staff(String sid, String name, String email, Instant now) {
        UUID id = account(sid, Role.STAFF, STAFF_PASSWORD, AccountStatus.ACTIVE, now);
        jdbc.sql("insert into staff_profile (account_id, staff_id, full_name, email) values (?,?,?,?)").params(id, sid, name, email).update();
        return id;
    }

    private void entitle(String table, String col, UUID account, UUID service, boolean enabled, Instant now) {
        jdbc.sql("insert into " + table + " (id, " + col + ", service_id, enabled, valid_from, created_at, updated_at) values (?,?,?,?,?,?,?)")
                .params(UUID.randomUUID(), account, service, enabled, Timestamp.from(now.minusSeconds(86400 * 30L)), Timestamp.from(now), Timestamp.from(now))
                .update();
    }

    private String storePhoto(String file) {
        try (InputStream in = new ClassPathResource("dev-seed/people/" + file).getInputStream()) {
            return photos.store(in.readAllBytes());
        } catch (IOException | RuntimeException e) {
            log.warn("Demo photo {} not stored: {}", file, e.getMessage());
            return null;
        }
    }
}
