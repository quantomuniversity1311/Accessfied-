package in.edu.quantumuniversity.access.audit;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.time.Campus;
import in.edu.quantumuniversity.access.common.web.Cursor;
import in.edu.quantumuniversity.access.common.web.CursorPage;
import in.edu.quantumuniversity.access.report.Spreadsheet;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Read-only audit history with filters and a controlled (itself audited) export. */
@RestController
@RequestMapping("/api/v1/admin/audit-events")
@Tag(name = "Admin: audit")
public class AuditController {
    private final JdbcClient jdbc;
    private final AuditService audit;
    private final TransactionTemplate tx;
    private final java.time.Clock clock;

    public AuditController(JdbcClient jdbc, AuditService audit, TransactionTemplate tx, java.time.Clock clock) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.tx = tx;
        this.clock = clock;
    }

    public record AuditEvent(UUID id, Instant at, UUID actorId, String actorLoginId, String action, String entityType,
                             UUID entityId, String safeDiff, UUID correlationId) {}

    private Map<String, Object> params(String actor, String action, LocalDate from, LocalDate to) {
        LocalDate f = from == null ? Campus.today(clock).minusDays(30) : from;
        LocalDate t = to == null ? Campus.today(clock) : to;
        if (t.isBefore(f) || ChronoUnit.DAYS.between(f, t) > 366) throw ApiException.badRequest("Choose a range of at most one year");
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("start", Timestamp.from(Campus.startOfDay(f)));
        p.put("end", Timestamp.from(Campus.startOfDay(t.plusDays(1))));
        p.put("actor", actor == null || actor.isBlank() ? null : actor.trim().toLowerCase());
        p.put("action", action == null || action.isBlank() ? null : action.trim().toUpperCase());
        return p;
    }

    private static final String QUERY = """
            select e.id, e.at, e.actor_id, a.login_id, e.action, e.entity_type, e.entity_id, e.safe_diff::text, e.correlation_id
            from audit_event e join account a on a.id = e.actor_id
            where e.at >= :start and e.at < :end
              and (cast(:actor as text) is null or a.login_id = :actor)
              and (cast(:action as text) is null or e.action = :action)
            """;

    private static AuditEvent map(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new AuditEvent(rs.getObject(1, UUID.class), rs.getTimestamp(2).toInstant(), rs.getObject(3, UUID.class), rs.getString(4),
                rs.getString(5), rs.getString(6), rs.getObject(7, UUID.class), rs.getString(8), rs.getObject(9, UUID.class));
    }

    @GetMapping
    public CursorPage<AuditEvent> list(@RequestParam(required = false) String actor, @RequestParam(required = false) String action,
                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                       @RequestParam(required = false) String cursor, @RequestParam(defaultValue = "50") int limit) {
        if (limit < 1 || limit > 200) throw ApiException.badRequest("1 <= limit <= 200");
        Map<String, Object> p = params(actor, action, from, to);
        Cursor c = Cursor.decode(cursor);
        p.put("cAt", c == null ? null : Timestamp.from(c.at()));
        p.put("cId", c == null ? null : c.id());
        p.put("limit", limit + 1);
        List<AuditEvent> rows = jdbc.sql(QUERY + " and (cast(:cAt as timestamptz) is null or (e.at, e.id) < (cast(:cAt as timestamptz), cast(:cId as uuid)))"
                        + " order by e.at desc, e.id desc limit :limit")
                .params(p).query((rs, n) -> map(rs)).list();
        String next = null;
        if (rows.size() > limit) {
            rows = new ArrayList<>(rows.subList(0, limit));
            AuditEvent last = rows.get(rows.size() - 1);
            next = new Cursor(last.at(), last.id()).encode();
        }
        return new CursorPage<>(rows, next);
    }

    @GetMapping("/actions")
    public List<String> actions() {
        return jdbc.sql("select distinct action from audit_event order by action").query(String.class).list();
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> export(@AuthenticationPrincipal AccountPrincipal principal,
                                         @RequestParam(required = false) String actor, @RequestParam(required = false) String action,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) throws IOException {
        Map<String, Object> p = params(actor, action, from, to);
        p.put("limit", 50_001);
        List<AuditEvent> rows = jdbc.sql(QUERY + " order by e.at desc, e.id desc limit :limit").params(p).query((rs, n) -> map(rs)).list();
        if (rows.size() > 50_000) throw ApiException.unprocessable("EXPORT_TOO_LARGE", "Narrow the filters (more than 50,000 events)", null);
        List<List<String>> table = rows.stream().map(e -> List.of(e.at().toString(), e.actorLoginId(), e.action(), e.entityType(),
                e.entityId() == null ? "" : e.entityId().toString(), e.safeDiff() == null ? "" : e.safeDiff(), e.correlationId().toString())).toList();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Spreadsheet.csv(out, List.of("at_utc", "actor", "action", "entity_type", "entity_id", "safe_diff", "correlation_id"), table);
        tx.executeWithoutResult(s -> audit.record(principal.accountId(), "AUDIT_EXPORTED", "AUDIT", null, Map.of("rows", rows.size())));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("audit.csv").build().toString())
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8")).body(out.toByteArray());
    }
}
