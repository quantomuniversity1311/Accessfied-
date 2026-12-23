package in.edu.quantumuniversity.access.report;

import com.fasterxml.jackson.annotation.JsonInclude;
import in.edu.quantumuniversity.access.common.config.QaProperties;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.time.Campus;
import in.edu.quantumuniversity.access.common.web.Cursor;
import in.edu.quantumuniversity.access.common.web.CursorPage;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Reports read only committed scan_attempt rows. Each (staff, request) produces exactly one row, so
 * idempotent retries are never double-counted (LLD p.17).
 */
@Service
public class ReportService {
    private final JdbcClient jdbc;
    private final Clock clock;
    private final QaProperties props;

    public ReportService(JdbcClient jdbc, Clock clock, QaProperties props) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.props = props;
    }

    public record Range(LocalDate from, LocalDate to, Instant start, Instant end) {}

    public Range range(LocalDate from, LocalDate to) {
        LocalDate today = Campus.today(clock);
        LocalDate f = from == null ? today : from;
        LocalDate t = to == null ? f : to;
        if (t.isBefore(f)) throw ApiException.badRequest("'to' must not be before 'from'");
        if (ChronoUnit.DAYS.between(f, t) + 1 > props.reports().maxRangeDays()) {
            throw ApiException.badRequest("Choose a date range of at most " + props.reports().maxRangeDays() + " days");
        }
        return new Range(f, t, Campus.startOfDay(f), Campus.startOfDay(t.plusDays(1)));
    }

    // ---------------------------------------------------------------- filters

    public record ScanFilter(LocalDate from, LocalDate to, UUID serviceId, String session, String studentId, String staffId,
                             String decision, String reasonCode, UUID studentAccount, UUID staffAccount, String q) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ScanRow(UUID id, Instant scannedAt, String decision, String reasonCode, UUID serviceId, String serviceName,
                          String sessionName, String studentId, String studentName, String staffId, String staffName,
                          Integer usedAfter, Integer maxScans) {}

    private static String like(String s) {
        return s == null || s.isBlank() ? null : "%" + s.trim().toLowerCase().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private Map<String, Object> params(ScanFilter f, Range r) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("start", Timestamp.from(r.start()));
        p.put("end", Timestamp.from(r.end()));
        p.put("service", f.serviceId());
        p.put("session", blank(f.session()));
        p.put("student", blank(f.studentId()));
        p.put("staff", blank(f.staffId()));
        p.put("decision", blank(f.decision()));
        p.put("reason", blank(f.reasonCode()));
        p.put("studentAcc", f.studentAccount());
        p.put("staffAcc", f.staffAccount());
        p.put("q", like(f.q()));
        return p;
    }

    private static final String FROM = """
            from scan_attempt a
            join service s on s.id = a.service_id
            join staff_profile sp on sp.account_id = a.staff_id
            left join student_profile st on st.account_id = a.student_id
            left join session_instance si on si.id = a.session_instance_id
            where a.scanned_at >= :start and a.scanned_at < :end
              and (cast(:service as uuid) is null or a.service_id = :service)
              and (cast(:session as text) is null or si.name_snapshot = :session)
              and (cast(:student as text) is null or st.student_id = :student)
              and (cast(:staff as text) is null or sp.staff_id = :staff)
              and (cast(:decision as text) is null or a.decision = :decision)
              and (cast(:reason as text) is null or a.reason_code = :reason)
              and (cast(:studentAcc as uuid) is null or a.student_id = :studentAcc)
              and (cast(:staffAcc as uuid) is null or a.staff_id = :staffAcc)
              and (cast(:q as text) is null or lower(st.full_name) like :q escape '\\' or lower(st.student_id) like :q escape '\\')
            """;

    private static final String COLUMNS = """
            select a.id, a.scanned_at, a.decision, a.reason_code, a.service_id, s.name, si.name_snapshot,
                   st.student_id, st.full_name, sp.staff_id, sp.full_name, a.used_after, a.max_scans
            """;

    private static ScanRow row(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new ScanRow(rs.getObject(1, UUID.class), rs.getTimestamp(2).toInstant(), rs.getString(3), rs.getString(4),
                rs.getObject(5, UUID.class), rs.getString(6), rs.getString(7), rs.getString(8), rs.getString(9),
                rs.getString(10), rs.getString(11), (Integer) rs.getObject(12), (Integer) rs.getObject(13));
    }

    public CursorPage<ScanRow> scans(ScanFilter f, String cursorToken, int limit) {
        Range r = range(f.from(), f.to());
        Cursor c = Cursor.decode(cursorToken);
        Map<String, Object> p = params(f, r);
        p.put("cAt", c == null ? null : Timestamp.from(c.at()));
        p.put("cId", c == null ? null : c.id());
        p.put("limit", limit + 1);
        List<ScanRow> rows = jdbc.sql(COLUMNS + FROM
                        + " and (cast(:cAt as timestamptz) is null or (a.scanned_at, a.id) < (cast(:cAt as timestamptz), cast(:cId as uuid)))"
                        + " order by a.scanned_at desc, a.id desc limit :limit")
                .params(p).query((rs, n) -> row(rs)).list();
        String next = null;
        if (rows.size() > limit) {
            rows = new ArrayList<>(rows.subList(0, limit));
            ScanRow last = rows.get(rows.size() - 1);
            next = new Cursor(last.scannedAt(), last.id()).encode();
        }
        return new CursorPage<>(rows, next);
    }

    public List<ScanRow> exportRows(ScanFilter f) {
        Range r = range(f.from(), f.to());
        Map<String, Object> p = params(f, r);
        int max = props.reports().maxExportRows();
        p.put("limit", max + 1);
        List<ScanRow> rows = jdbc.sql(COLUMNS + FROM + " order by a.scanned_at desc, a.id desc limit :limit").params(p)
                .query((rs, n) -> row(rs)).list();
        if (rows.size() > max) {
            throw ApiException.unprocessable("EXPORT_TOO_LARGE", "More than " + max + " rows match. Narrow the filters.", null);
        }
        return rows;
    }

    // ---------------------------------------------------------------- summary

    public record Count(UUID id, String label, String service, long granted, long denied) {}

    public record ReasonCount(String reasonCode, long count) {}

    public record Summary(LocalDate from, LocalDate to, Instant serverTime, long activeStudents, long activeServices,
                          long activeStaff, long granted, long denied, List<Count> byService, List<Count> bySession,
                          List<ReasonCount> byReason, List<ScanRow> recent) {}

    public Summary summary(LocalDate from, LocalDate to, UUID serviceId) {
        Range r = range(from, to);
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("start", Timestamp.from(r.start()));
        p.put("end", Timestamp.from(r.end()));
        p.put("svc", serviceId);
        long students = jdbc.sql("select count(*) from account where role = 'STUDENT' and status = 'ACTIVE'").query(Long.class).single();
        long staff = jdbc.sql("select count(*) from account where role = 'STAFF' and status = 'ACTIVE'").query(Long.class).single();
        long services = jdbc.sql("select count(*) from service where active and archived_at is null").query(Long.class).single();
        String svcFilter = " and (cast(:svc as uuid) is null or a.service_id = :svc)";
        List<Count> byService = jdbc.sql("""
                select s.id, s.name, s.name, count(*) filter (where a.decision = 'GRANTED'), count(*) filter (where a.decision = 'DENIED')
                from scan_attempt a join service s on s.id = a.service_id
                where a.scanned_at >= :start and a.scanned_at < :end""" + svcFilter + " group by s.id, s.name order by s.name")
                .params(p).query((rs, n) -> new Count(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getLong(4), rs.getLong(5))).list();
        List<Count> bySession = jdbc.sql("""
                select si.id, si.name_snapshot || ' · ' || to_char(si.starts_at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI'), s.name,
                  count(*) filter (where a.decision = 'GRANTED'), count(*) filter (where a.decision = 'DENIED')
                from scan_attempt a join service s on s.id = a.service_id join session_instance si on si.id = a.session_instance_id
                where a.scanned_at >= :start and a.scanned_at < :end""" + svcFilter
                        + " group by si.id, si.name_snapshot, si.starts_at, s.name order by si.starts_at desc limit 100")
                .params(p).query((rs, n) -> new Count(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getLong(4), rs.getLong(5))).list();
        List<ReasonCount> byReason = jdbc.sql("""
                select a.reason_code, count(*) from scan_attempt a
                where a.scanned_at >= :start and a.scanned_at < :end and a.decision = 'DENIED'""" + svcFilter
                        + " group by a.reason_code order by count(*) desc")
                .params(p).query((rs, n) -> new ReasonCount(rs.getString(1), rs.getLong(2))).list();
        long granted = byService.stream().mapToLong(Count::granted).sum();
        long denied = byService.stream().mapToLong(Count::denied).sum();
        List<ScanRow> recent = scans(new ScanFilter(r.from(), r.to(), serviceId, null, null, null, null, null, null, null, null), null, 10).items();
        return new Summary(r.from(), r.to(), clock.instant(), students, services, staff, granted, denied, byService, bySession, byReason, recent);
    }
}
