package in.edu.quantumuniversity.access.scan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import in.edu.quantumuniversity.access.common.crypto.Tokens;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.qr.QrTokenService;
import in.edu.quantumuniversity.access.support.Fixtures;
import in.edu.quantumuniversity.access.support.Fixtures.Person;
import in.edu.quantumuniversity.access.support.Fixtures.Rule;
import in.edu.quantumuniversity.access.support.IntegrationTest;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.support.TransactionTemplate;

/** LLD p.19 acceptance tests T01-T09 against real PostgreSQL. */
class VerificationIT extends IntegrationTest {
    @Autowired
    VerificationService verification;
    @Autowired
    TransactionTemplate tx;
    @Autowired
    QrTokenService qrTokens;

    UUID mess;
    Person staff;
    Person student;

    @BeforeEach
    void setUp() {
        mess = fx.mess(BASE_DATE.minusDays(7));
        staff = fx.staff("QS-0001");
        student = fx.student("QU27-0001");
        fx.entitleStaff(staff, mess);
        fx.entitleStudent(student, mess);
    }

    ScanResult scan(Person who, UUID service, String token) {
        return verification.verify(who.principal(), UUID.randomUUID(), service, token);
    }

    @Test
    @DisplayName("T01/T02 first breakfast scan grants; a repeat in the same window is LIMIT_REACHED and does not consume")
    void firstScanThenRepeat() {
        clock.set(at(BASE_DATE, "08:35"));
        ScanResult first = scan(staff, mess, fx.qr(student));
        assertThat(first.decision()).isEqualTo("GRANTED");
        assertThat(first.reasonCode()).isEqualTo("OK");
        assertThat(first.session()).isEqualTo("Breakfast");
        assertThat(first.service()).isEqualTo("Mess");
        assertThat(first.student().id()).isEqualTo("QU27-0001");
        assertThat(first.usage().used()).isEqualTo(1);
        assertThat(first.usage().max()).isEqualTo(1);
        assertThat(first.usage().remaining()).isZero();
        assertThat(first.replayed()).isFalse();
        assertThat(first.scannedAt()).isEqualTo(at(BASE_DATE, "08:35"));

        clock.set(at(BASE_DATE, "08:50"));
        ScanResult second = scan(staff, mess, fx.qr(student)); // a refreshed QR does not reset usage
        assertThat(second.decision()).isEqualTo("DENIED");
        assertThat(second.reasonCode()).isEqualTo("LIMIT_REACHED");
        assertThat(second.lastGrantedAt()).isEqualTo(at(BASE_DATE, "08:35"));
        assertThat(second.usage().used()).isEqualTo(1);
        assertThat(fx.used(student)).isEqualTo(1);
        assertThat(fx.count("scan_attempt")).isEqualTo(2);
    }

    @Test
    @DisplayName("T03 lunch and the following day's breakfast have independent quota windows")
    void nextSessionAndNextDay() {
        clock.set(at(BASE_DATE, "08:10"));
        assertThat(scan(staff, mess, fx.qr(student)).decision()).isEqualTo("GRANTED");
        clock.set(at(BASE_DATE, "12:31"));
        ScanResult lunch = scan(staff, mess, fx.qr(student));
        assertThat(lunch.decision()).isEqualTo("GRANTED");
        assertThat(lunch.session()).isEqualTo("Lunch");
        clock.set(at(BASE_DATE.plusDays(1), "08:01"));
        ScanResult nextDay = scan(staff, mess, fx.qr(student));
        assertThat(nextDay.decision()).isEqualTo("GRANTED");
        assertThat(nextDay.session()).isEqualTo("Breakfast");
    }

    @Test
    @DisplayName("T04 start is inclusive, end is exclusive; outside a session is SESSION_CLOSED with next session")
    void timeBounds() {
        clock.set(at(BASE_DATE, "08:00"));
        assertThat(scan(staff, mess, fx.qr(student)).decision()).isEqualTo("GRANTED");
        Person other = fx.student("QU27-0002");
        fx.entitleStudent(other, mess);
        clock.set(at(BASE_DATE, "09:30"));
        ScanResult closed = scan(staff, mess, fx.qr(other));
        assertThat(closed.reasonCode()).isEqualTo("SESSION_CLOSED");
        assertThat(closed.nextSession().name()).isEqualTo("Lunch");
        assertThat(closed.previousSession().name()).isEqualTo("Breakfast");
        assertThat(closed.usage()).isNull();
        assertThat(fx.used(other)).isZero();
        clock.set(at(BASE_DATE, "09:29").plusSeconds(59));
        assertThat(scan(staff, mess, fx.qr(other)).decision()).isEqualTo("GRANTED");
    }

    @Test
    @DisplayName("T04 overnight session across the IST date rollover uses the start date's window")
    void overnightAndRollover() {
        UUID hostel = fx.service("HOSTEL");
        fx.publishedRevision(hostel, BASE_DATE.minusDays(7), "SESSION", null, List.of(new Rule("Late entry", "22:00", "01:00", 1)));
        fx.materialize(hostel);
        fx.entitleStaff(staff, hostel);
        fx.entitleStudent(student, hostel);
        clock.set(at(BASE_DATE, "23:59"));
        assertThat(scan(staff, hostel, fx.qr(student)).decision()).isEqualTo("GRANTED");
        clock.set(at(BASE_DATE.plusDays(1), "00:30")); // next IST date, same Monday-night session
        ScanResult again = scan(staff, hostel, fx.qr(student));
        assertThat(again.reasonCode()).isEqualTo("LIMIT_REACHED");
        clock.set(at(BASE_DATE.plusDays(1), "01:00"));
        assertThat(scan(staff, hostel, fx.qr(student)).reasonCode()).isEqualTo("SESSION_CLOSED");
        clock.set(at(BASE_DATE.plusDays(1), "22:00"));
        assertThat(scan(staff, hostel, fx.qr(student)).decision()).isEqualTo("GRANTED");
    }

    @Test
    @DisplayName("T05 SESSION max 2 grants twice; DAILY shares quota across sessions; UNLIMITED logs every scan")
    void configurableLimits() {
        UUID twice = fx.service("TWICE");
        fx.publishedRevision(twice, BASE_DATE.minusDays(7), "SESSION", null, List.of(new Rule("Window", "08:00", "10:00", 2)));
        UUID daily = fx.service("PARKING");
        fx.publishedRevision(daily, BASE_DATE.minusDays(7), "DAILY", 2, List.of(new Rule("Morning", "07:00", "12:00", null),
                new Rule("Evening", "16:00", "20:00", null)));
        UUID unlimited = fx.service("GATE");
        fx.publishedRevision(unlimited, BASE_DATE.minusDays(7), "UNLIMITED", null, List.of(new Rule("Day", "06:00", "22:00", null)));
        for (UUID s : List.of(twice, daily, unlimited)) {
            fx.materialize(s);
            fx.entitleStaff(staff, s);
            fx.entitleStudent(student, s);
        }
        clock.set(at(BASE_DATE, "08:30"));
        assertThat(scan(staff, twice, fx.qr(student)).decision()).isEqualTo("GRANTED");
        ScanResult second = scan(staff, twice, fx.qr(student));
        assertThat(second.decision()).isEqualTo("GRANTED");
        assertThat(second.usage().used()).isEqualTo(2);
        assertThat(scan(staff, twice, fx.qr(student)).reasonCode()).isEqualTo("LIMIT_REACHED");

        assertThat(scan(staff, daily, fx.qr(student)).decision()).isEqualTo("GRANTED");
        clock.set(at(BASE_DATE, "16:30"));
        ScanResult eveningFirst = scan(staff, daily, fx.qr(student));
        assertThat(eveningFirst.decision()).isEqualTo("GRANTED");
        assertThat(eveningFirst.usage().used()).isEqualTo(2);
        assertThat(scan(staff, daily, fx.qr(student)).reasonCode()).isEqualTo("LIMIT_REACHED");

        for (int i = 1; i <= 5; i++) {
            ScanResult u = scan(staff, unlimited, fx.qr(student));
            assertThat(u.decision()).isEqualTo("GRANTED");
            assertThat(u.usage().used()).isEqualTo(i);
            assertThat(u.usage().max()).isNull();
        }
        assertThat(fx.jdbc().sql("select count(*) from scan_attempt where service_id = ?").param(unlimited).query(Long.class).single()).isEqualTo(5);
    }

    @Test
    @DisplayName("T06 20 simultaneous distinct requests against limit 1: exactly one grant, 19 LIMIT_REACHED, used_count = 1")
    void concurrencyLimitOne() throws Exception {
        clock.set(at(BASE_DATE, "08:15"));
        List<Person> staffMembers = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            Person s = fx.staff("QS-C" + i);
            fx.entitleStaff(s, mess);
            staffMembers.add(s);
        }
        List<ScanResult> results = concurrently(20, i -> scan(staffMembers.get(i), mess, fx.qr(student)));
        assertThat(results.stream().filter(r -> r.decision().equals("GRANTED")).count()).isEqualTo(1);
        assertThat(results.stream().filter(r -> r.reasonCode().equals("LIMIT_REACHED")).count()).isEqualTo(19);
        assertThat(fx.used(student)).isEqualTo(1);
        assertThat(fx.count("scan_attempt")).isEqualTo(20);
    }

    @Test
    @DisplayName("T06 concurrency with limit 2: exactly two grants")
    void concurrencyLimitTwo() throws Exception {
        UUID twice = fx.service("TWICE");
        fx.publishedRevision(twice, BASE_DATE.minusDays(7), "SESSION", null, List.of(new Rule("Window", "08:00", "10:00", 2)));
        fx.materialize(twice);
        fx.entitleStaff(staff, twice);
        fx.entitleStudent(student, twice);
        clock.set(at(BASE_DATE, "08:15"));
        String token = fx.qr(student);
        List<ScanResult> results = concurrently(20, i -> scan(staff, twice, token));
        assertThat(results.stream().filter(r -> r.decision().equals("GRANTED")).count()).isEqualTo(2);
        assertThat(results.stream().filter(r -> r.reasonCode().equals("LIMIT_REACHED")).count()).isEqualTo(18);
        assertThat(fx.used(student)).isEqualTo(2);
    }

    @Test
    @DisplayName("T07 same key + payload replays the committed decision; mismatched payload is 409")
    void idempotency() {
        clock.set(at(BASE_DATE, "08:20"));
        UUID key = UUID.randomUUID();
        String token = fx.qr(student);
        ScanResult first = verification.verify(staff.principal(), key, mess, token);
        clock.advance(Duration.ofMinutes(5)); // later, the replay returns the original
        ScanResult replay = verification.verify(staff.principal(), key, mess, token);
        assertThat(first.decision()).isEqualTo("GRANTED");
        assertThat(replay.decision()).isEqualTo("GRANTED");
        assertThat(replay.replayed()).isTrue();
        assertThat(replay.scanId()).isEqualTo(first.scanId());
        assertThat(fx.used(student)).isEqualTo(1);
        assertThat(fx.count("scan_attempt")).isEqualTo(1);

        String other = fx.qr(fx.student("QU27-0909"));
        assertThatThrownBy(() -> verification.verify(staff.principal(), key, mess, other))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.status()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(e.code()).isEqualTo("IDEMPOTENCY_CONFLICT");
                });
    }

    @Test
    @DisplayName("T07 concurrent retries with the same key produce one decision")
    void concurrentSameKey() throws Exception {
        clock.set(at(BASE_DATE, "08:20"));
        UUID key = UUID.randomUUID();
        String token = fx.qr(student);
        List<ScanResult> results = concurrently(10, i -> verification.verify(staff.principal(), key, mess, token));
        assertThat(results).extracting(ScanResult::scanId).containsOnly(results.get(0).scanId());
        assertThat(results.stream().filter(r -> !r.replayed()).count()).isEqualTo(1);
        assertThat(fx.used(student)).isEqualTo(1);
        assertThat(fx.count("scan_attempt")).isEqualTo(1);
    }

    @Test
    @DisplayName("T08 malformed, expired and revoked QR codes are denied without revealing identity")
    void invalidCredentials() {
        clock.set(at(BASE_DATE, "08:20"));
        ScanResult malformed = scan(staff, mess, "not-a-code");
        assertThat(malformed.reasonCode()).isEqualTo("QR_INVALID");
        assertThat(malformed.student()).isNull();
        ScanResult unknown = scan(staff, mess, "QA1:" + "A".repeat(43));
        assertThat(unknown.reasonCode()).isEqualTo("QR_INVALID");

        // Only codes issued before codes became permanent have an expiry.
        byte[] old = Tokens.randomBytes(32);
        fx.jdbc().sql("insert into qr_token (token_hash, student_id, epoch, issued_at, expires_at) values (?, ?, 0, ?, ?)")
                .params(Tokens.sha256(old), student.id(), Timestamp.from(clock.instant().minusSeconds(45)), Timestamp.from(clock.instant())).update();
        String token = "QA1:" + Tokens.base64Url(old);
        ScanResult expired = scan(staff, mess, token);
        assertThat(expired.reasonCode()).isEqualTo("QR_EXPIRED");
        assertThat(expired.student()).isNull();

        String fresh = fx.qr(student);
        fx.jdbc().sql("update student_profile set qr_epoch = qr_epoch + 1 where account_id = ?").param(student.id()).update();
        ScanResult revoked = scan(staff, mess, fresh);
        assertThat(revoked.reasonCode()).isEqualTo("QR_REVOKED");
        assertThat(revoked.student()).isNull();
        assertThat(fx.used(student)).isZero();
    }

    @Test
    @DisplayName("A student's QR code is permanent and unique to them until it is reset")
    void permanentCode() {
        clock.set(at(BASE_DATE, "08:20"));
        String code = fx.qr(student);
        assertThat(fx.qr(fx.student("QU27-0910"))).isNotEqualTo(code);
        clock.advance(Duration.ofDays(1));
        assertThat(fx.qr(student)).isEqualTo(code);
        assertThat(scan(staff, mess, code).decision()).isEqualTo("GRANTED");
        clock.advance(Duration.ofDays(2000));
        qrTokens.cleanup();
        assertThat(fx.qr(student)).isEqualTo(code);
        assertThat(scan(staff, mess, code).reasonCode()).isNotIn("QR_INVALID", "QR_EXPIRED", "QR_REVOKED");
        assertThat(fx.jdbc().sql("select count(*) from qr_token where student_id = ?").param(student.id()).query(Long.class).single()).isEqualTo(1);
    }

    @Test
    @DisplayName("T08 inactive student, disabled service, unassigned service and no schedule are denied")
    void businessDenials() {
        clock.set(at(BASE_DATE, "08:20"));
        Person inactive = fx.student("QU27-0099", "Inactive Student", "INACTIVE");
        fx.entitleStudent(inactive, mess);
        ScanResult r1 = scan(staff, mess, qrBypassingStatus(inactive));
        assertThat(r1.reasonCode()).isEqualTo("STUDENT_INACTIVE");

        Person unassigned = fx.student("QU27-0100");
        assertThat(scan(staff, mess, fx.qr(unassigned)).reasonCode()).isEqualTo("SERVICE_NOT_ASSIGNED");

        Person expiredAssignment = fx.student("QU27-0101");
        fx.entitle("student_entitlement", "student_id", expiredAssignment.id(), mess, true,
                clock.instant().minus(Duration.ofDays(10)), clock.instant().minus(Duration.ofDays(1)));
        assertThat(scan(staff, mess, fx.qr(expiredAssignment)).reasonCode()).isEqualTo("SERVICE_NOT_ASSIGNED");

        UUID unscheduled = fx.service("NOSCHED");
        fx.entitleStaff(staff, unscheduled);
        fx.entitleStudent(student, unscheduled);
        assertThat(scan(staff, unscheduled, fx.qr(student)).reasonCode()).isEqualTo("SCHEDULE_UNAVAILABLE");

        fx.jdbc().sql("update service set active = false where id = ?").param(mess).update();
        assertThat(scan(staff, mess, fx.qr(student)).reasonCode()).isEqualTo("SERVICE_DISABLED");
        assertThat(fx.used(student)).isZero();
    }

    /** Inactive students can't request codes; simulate a code issued before deactivation. */
    private String qrBypassingStatus(Person p) {
        fx.jdbc().sql("update account set status = 'ACTIVE' where id = ?").param(p.id()).update();
        String token = fx.qr(p);
        fx.jdbc().sql("update account set status = 'INACTIVE' where id = ?").param(p.id()).update();
        return token;
    }

    @Test
    @DisplayName("T08 unauthorized staff get 403 STAFF_FORBIDDEN and no student data; nothing is recorded")
    void unauthorizedStaff() {
        clock.set(at(BASE_DATE, "08:20"));
        Person outsider = fx.staff("QS-9999");
        assertThatThrownBy(() -> scan(outsider, mess, fx.qr(student)))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.status()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(e.code()).isEqualTo("STAFF_FORBIDDEN");
                    assertThat(e.getMessage()).doesNotContain("QU27");
                });
        assertThat(fx.count("scan_attempt")).isZero();
        assertThat(fx.count("scan_request")).isZero();
        assertThatThrownBy(() -> scan(staff, UUID.randomUUID(), fx.qr(student))).isInstanceOf(ApiException.class);
    }

    @Test
    @DisplayName("Rollback: if the attempt cannot be persisted, the quota increment and the reservation roll back")
    void rollbackKeepsQuotaAndAttemptAtomic() {
        clock.set(at(BASE_DATE, "08:20"));
        fx.jdbc().sql("""
                create or replace function qa_test_fail() returns trigger language plpgsql as $$
                begin raise exception 'simulated failure'; end $$
                """).update();
        fx.jdbc().sql("create trigger qa_test_fail before insert on scan_attempt for each row execute function qa_test_fail()").update();
        try {
            assertThatThrownBy(() -> scan(staff, mess, fx.qr(student))).isInstanceOf(RuntimeException.class);
            assertThat(fx.used(student)).isZero();
            assertThat(fx.count("scan_request")).isZero();
            assertThat(fx.count("scan_attempt")).isZero();
        } finally {
            fx.jdbc().sql("drop trigger qa_test_fail on scan_attempt").update();
        }
        assertThat(scan(staff, mess, fx.qr(student)).decision()).isEqualTo("GRANTED");
    }

    @Test
    @DisplayName("T09 a service pause committed concurrently with a scan is strictly ordered (service row lock)")
    void pauseOrderedWithScan() throws Exception {
        clock.set(at(BASE_DATE, "08:20"));
        String token = fx.qr(student);
        CountDownLatch paused = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> admin = pool.submit(() -> tx.executeWithoutResult(s -> {
                fx.jdbc().sql("update service set active = false where id = ?").param(mess).update();
                paused.countDown();
                try {
                    release.await(5, TimeUnit.SECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }));
            assertThat(paused.await(5, TimeUnit.SECONDS)).isTrue();
            Future<ScanResult> scan = pool.submit(() -> scan(staff, mess, token));
            Thread.sleep(300);
            assertThat(scan.isDone()).as("scan waits for the pause to commit").isFalse();
            release.countDown();
            admin.get(5, TimeUnit.SECONDS);
            assertThat(scan.get(5, TimeUnit.SECONDS).reasonCode()).isEqualTo("SERVICE_DISABLED");
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    @DisplayName("T09 a QR revocation committed concurrently with a scan is strictly ordered (account row lock)")
    void revokeOrderedWithScan() throws Exception {
        clock.set(at(BASE_DATE, "08:20"));
        String token = fx.qr(student);
        CountDownLatch locked = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> admin = pool.submit(() -> tx.executeWithoutResult(s -> {
                fx.jdbc().sql("select id from account where id = ? for no key update").param(student.id()).query(UUID.class).single();
                fx.jdbc().sql("update student_profile set qr_epoch = qr_epoch + 1 where account_id = ?").param(student.id()).update();
                locked.countDown();
                try {
                    release.await(5, TimeUnit.SECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }));
            assertThat(locked.await(5, TimeUnit.SECONDS)).isTrue();
            Future<ScanResult> scan = pool.submit(() -> scan(staff, mess, token));
            Thread.sleep(300);
            assertThat(scan.isDone()).isFalse();
            release.countDown();
            admin.get(5, TimeUnit.SECONDS);
            assertThat(scan.get(5, TimeUnit.SECONDS).reasonCode()).isEqualTo("QR_REVOKED");
        } finally {
            pool.shutdownNow();
        }
    }

    interface Task {
        ScanResult run(int i) throws Exception;
    }

    static List<ScanResult> concurrently(int n, Task task) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(n);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<ScanResult>> futures = new ArrayList<>();
            for (int i = 0; i < n; i++) {
                final int idx = i;
                Callable<ScanResult> c = () -> {
                    start.await();
                    return task.run(idx);
                };
                futures.add(pool.submit(c));
            }
            start.countDown();
            List<ScanResult> out = new ArrayList<>();
            for (Future<ScanResult> f : futures) out.add(f.get(30, TimeUnit.SECONDS));
            return out;
        } finally {
            pool.shutdownNow();
        }
    }

    @SuppressWarnings("unused")
    private static String pw() {
        return Fixtures.PASSWORD;
    }
}
