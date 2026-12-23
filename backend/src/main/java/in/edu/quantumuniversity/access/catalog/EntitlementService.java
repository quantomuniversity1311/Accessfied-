package in.edu.quantumuniversity.access.catalog;

import in.edu.quantumuniversity.access.audit.AuditService;
import in.edu.quantumuniversity.access.common.error.ApiException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Student and staff entitlements. Every mutation first takes an exclusive lock on the account row
 * (the guard row that verification locks FOR SHARE), so an entitlement change and a concurrent
 * scan are strictly ordered (LLD p.13).
 */
@Service
public class EntitlementService {
    public enum Kind {
        STUDENT("student_entitlement", "student_id", "student_profile", "STUDENT"),
        STAFF("staff_entitlement", "staff_id", "staff_profile", "STAFF");

        final String table;
        final String column;
        final String profile;
        final String role;

        Kind(String table, String column, String profile, String role) {
            this.table = table;
            this.column = column;
            this.profile = profile;
            this.role = role;
        }
    }

    private final JdbcClient jdbc;
    private final AuditService audit;
    private final Clock clock;

    public EntitlementService(JdbcClient jdbc, AuditService audit, Clock clock) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.clock = clock;
    }

    private void lockAccount(UUID accountId, Kind kind) {
        jdbc.sql("select a.id from account a join " + kind.profile + " p on p.account_id = a.id where a.id = ? for no key update of a")
                .param(accountId).query(UUID.class).optional()
                .orElseThrow(() -> ApiException.notFound(kind == Kind.STUDENT ? "Student" : "Staff member"));
    }

    private void requireAssignableService(UUID serviceId) {
        Boolean archived = jdbc.sql("select archived_at is not null from service where id = ?").param(serviceId)
                .query(Boolean.class).optional().orElseThrow(() -> ApiException.notFound("Service"));
        if (archived) {
            throw ApiException.conflict("SERVICE_ARCHIVED", "Archived services can't be assigned");
        }
    }

    private static void checkValidity(Instant from, Instant to) {
        if (to != null && !to.isAfter(from)) {
            throw ApiException.validation("Invalid validity", Map.of("validTo", "Must be after the start"));
        }
    }

    @Transactional
    public EntitlementDtos.Assignment put(UUID actorId, Kind kind, UUID accountId, UUID serviceId, EntitlementDtos.AssignmentRequest req) {
        lockAccount(accountId, kind);
        requireAssignableService(serviceId);
        Instant now = clock.instant();
        Instant from = req.validFrom() != null ? req.validFrom() : now;
        checkValidity(from, req.validTo());
        upsert(kind, accountId, serviceId, req.enabled(), from, req.validTo(), now);
        Map<String, Object> diff = new LinkedHashMap<>();
        diff.put("serviceId", serviceId.toString());
        diff.put("enabled", req.enabled());
        diff.put("validFrom", from.toString());
        diff.put("validTo", req.validTo() == null ? null : req.validTo().toString());
        audit.record(actorId, kind.role + "_ENTITLEMENT_SET", kind.role, accountId, diff);
        return list(kind, accountId).stream().filter(a -> a.serviceId().equals(serviceId)).findFirst().orElseThrow();
    }

    private void upsert(Kind kind, UUID accountId, UUID serviceId, boolean enabled, Instant from, Instant to, Instant now) {
        jdbc.sql("insert into " + kind.table + " (id, " + kind.column + ", service_id, enabled, valid_from, valid_to, created_at, updated_at) "
                        + "values (?,?,?,?,?,?,?,?) on conflict (" + kind.column + ", service_id) do update set "
                        + "enabled = excluded.enabled, valid_from = excluded.valid_from, valid_to = excluded.valid_to, updated_at = excluded.updated_at")
                .params(UUID.randomUUID(), accountId, serviceId, enabled, Timestamp.from(from), to == null ? null : Timestamp.from(to),
                        Timestamp.from(now), Timestamp.from(now))
                .update();
    }

    public List<EntitlementDtos.Assignment> list(Kind kind, UUID accountId) {
        Timestamp now = Timestamp.from(clock.instant());
        return jdbc.sql("select s.id, s.code, s.name, s.active, e.enabled, e.valid_from, e.valid_to, "
                        + "(e.enabled and e.valid_from <= ? and (e.valid_to is null or e.valid_to > ?)) "
                        + "from " + kind.table + " e join service s on s.id = e.service_id where e." + kind.column + " = ? order by s.name")
                .params(now, now, accountId)
                .query((rs, n) -> new EntitlementDtos.Assignment(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getBoolean(4), rs.getBoolean(5), rs.getTimestamp(6).toInstant(),
                        rs.getTimestamp(7) == null ? null : rs.getTimestamp(7).toInstant(), rs.getBoolean(8)))
                .list();
    }

    public enum BulkAction { ASSIGN, REMOVE }

    public record BulkItem(String studentId, String result) {}

    public record BulkResult(UUID requestId, BulkAction action, int requested, int applied, List<BulkItem> results) {}

    /** Assign or remove one service for many students (by student ID string) in one transaction. */
    @Transactional
    public BulkResult bulkStudents(UUID actorId, UUID requestId, UUID serviceId, BulkAction action, List<String> studentIds,
                                   Instant validFrom, Instant validTo) {
        if (action == BulkAction.ASSIGN) {
            requireAssignableService(serviceId);
        } else {
            jdbc.sql("select id from service where id = ?").param(serviceId).query(UUID.class).optional()
                    .orElseThrow(() -> ApiException.notFound("Service"));
        }
        Instant now = clock.instant();
        Instant from = validFrom != null ? validFrom : now;
        checkValidity(from, validTo);

        List<String> wanted = studentIds.stream().map(String::trim).filter(s -> !s.isEmpty()).distinct().toList();
        Map<String, UUID> byStudentId = new HashMap<>();
        if (!wanted.isEmpty()) {
            jdbc.sql("select student_id, account_id from student_profile where student_id in (:ids)")
                    .param("ids", wanted)
                    .query((rs, n) -> Map.entry(rs.getString(1), rs.getObject(2, UUID.class)))
                    .list().forEach(e -> byStudentId.put(e.getKey(), e.getValue()));
        }
        // Lock accounts in UUID order (consistent lock ordering prevents deadlocks with scans and other bulk jobs).
        List<UUID> ids = new ArrayList<>(byStudentId.values());
        ids.sort(Comparator.naturalOrder());
        if (!ids.isEmpty()) {
            jdbc.sql("select id from account where id in (:ids) order by id for no key update").param("ids", ids).query(UUID.class).list();
        }
        List<BulkItem> results = new ArrayList<>();
        int applied = 0;
        for (String sid : wanted) {
            UUID acc = byStudentId.get(sid);
            if (acc == null) {
                results.add(new BulkItem(sid, "NOT_FOUND"));
                continue;
            }
            if (action == BulkAction.ASSIGN) {
                upsert(Kind.STUDENT, acc, serviceId, true, from, validTo, now);
                results.add(new BulkItem(sid, "ASSIGNED"));
                applied++;
            } else {
                int n = jdbc.sql("update student_entitlement set enabled = false, updated_at = ? where student_id = ? and service_id = ? and enabled")
                        .params(Timestamp.from(now), acc, serviceId).update();
                results.add(new BulkItem(sid, n > 0 ? "REMOVED" : "UNCHANGED"));
                applied += n;
            }
        }
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("requestId", requestId.toString());
        summary.put("action", action.name());
        summary.put("requested", wanted.size());
        summary.put("applied", applied);
        summary.put("notFound", results.stream().filter(r -> r.result().equals("NOT_FOUND")).count());
        audit.record(actorId, "BULK_ASSIGNMENT", "SERVICE", serviceId, summary);
        return new BulkResult(requestId, action, wanted.size(), applied, results);
    }

    /** Applies an explicit service list from an import for one student (codes already validated). */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void replaceStudentServices(UUID accountId, List<UUID> serviceIds) {
        Instant now = clock.instant();
        var stmt = jdbc.sql("update student_entitlement set enabled = false, updated_at = :now where student_id = :acc and enabled"
                        + (serviceIds.isEmpty() ? "" : " and service_id not in (:ids)"))
                .param("now", Timestamp.from(now)).param("acc", accountId);
        if (!serviceIds.isEmpty()) {
            stmt = stmt.param("ids", serviceIds);
        }
        stmt.update();
        // Keep assignments that are already current untouched, so their original valid_from survives re-imports.
        java.util.Set<UUID> current = new java.util.HashSet<>(jdbc.sql(
                        "select service_id from student_entitlement where student_id = :acc and enabled and valid_from <= :now and (valid_to is null or valid_to > :now)")
                .param("acc", accountId).param("now", Timestamp.from(now)).query(UUID.class).list());
        for (UUID sid : serviceIds) {
            if (!current.contains(sid)) {
                upsert(Kind.STUDENT, accountId, sid, true, now, null, now);
            }
        }
    }
}
