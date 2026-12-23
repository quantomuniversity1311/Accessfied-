package in.edu.quantumuniversity.access.catalog;

import in.edu.quantumuniversity.access.audit.AuditService;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.web.IfMatch;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CatalogService {
    private final CampusServiceRepository repo;
    private final JdbcClient jdbc;
    private final AuditService audit;
    private final Clock clock;

    public CatalogService(CampusServiceRepository repo, JdbcClient jdbc, AuditService audit, Clock clock) {
        this.repo = repo;
        this.jdbc = jdbc;
        this.audit = audit;
        this.clock = clock;
    }

    public record ServiceSummary(UUID id, String code, String name, boolean active, Instant archivedAt, long version,
                                 String currentMode, Integer currentDailyLimit, long assignedStudents, long assignedStaff,
                                 boolean hasDraft) {}

    public List<ServiceSummary> list(boolean includeArchived) {
        Timestamp now = Timestamp.from(clock.instant());
        java.time.LocalDate today = in.edu.quantumuniversity.access.common.time.Campus.today(clock);
        return jdbc.sql("""
                select s.id, s.code, s.name, s.active, s.archived_at, s.version,
                  (select p.mode from policy_revision p where p.service_id = s.id and p.status = 'PUBLISHED'
                     and p.effective_date <= :today order by p.effective_date desc limit 1),
                  (select p.daily_limit from policy_revision p where p.service_id = s.id and p.status = 'PUBLISHED'
                     and p.effective_date <= :today order by p.effective_date desc limit 1),
                  (select count(*) from student_entitlement e where e.service_id = s.id and e.enabled
                     and e.valid_from <= :now and (e.valid_to is null or e.valid_to > :now)),
                  (select count(*) from staff_entitlement e where e.service_id = s.id and e.enabled
                     and e.valid_from <= :now and (e.valid_to is null or e.valid_to > :now)),
                  exists (select 1 from policy_revision p where p.service_id = s.id and p.status = 'DRAFT')
                from service s where (:all or s.archived_at is null) order by s.name
                """)
                .param("today", today).param("now", now).param("all", includeArchived)
                .query((rs, n) -> new ServiceSummary(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getBoolean(4),
                        rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant(), rs.getLong(6), rs.getString(7),
                        (Integer) rs.getObject(8), rs.getLong(9), rs.getLong(10), rs.getBoolean(11)))
                .list();
    }

    public ServiceSummary get(UUID id) {
        return list(true).stream().filter(s -> s.id().equals(id)).findFirst().orElseThrow(() -> ApiException.notFound("Service"));
    }

    @Transactional
    public ServiceSummary create(UUID actorId, String rawCode, String name, boolean active) {
        String code = rawCode.trim().toUpperCase(Locale.ROOT);
        if (!code.matches("^[A-Z0-9_]{2,32}$")) {
            throw ApiException.validation("Invalid input", Map.of("code", "Use 2-32 letters, digits or underscores"));
        }
        if (repo.existsByCode(code)) {
            throw ApiException.validation("Invalid input", Map.of("code", "This code is already used"));
        }
        CampusService s = new CampusService(UUID.randomUUID(), code, name.trim(), active, clock.instant());
        repo.saveAndFlush(s);
        audit.record(actorId, "SERVICE_CREATED", "SERVICE", s.getId(), Map.of("code", code, "name", s.getName(), "active", active));
        return get(s.getId());
    }

    /** Name, active (immediate pause/resume) and archive. The service row is the guard row for scans. */
    @Transactional
    public ServiceSummary update(UUID actorId, UUID id, String ifMatch, String name, boolean active, boolean archived) {
        CampusService s = repo.findById(id).orElseThrow(() -> ApiException.notFound("Service"));
        IfMatch.check(ifMatch, s.getVersion());
        Map<String, Object> diff = new LinkedHashMap<>();
        if (!s.getName().equals(name.trim())) {
            diff.put("name", Map.of("from", s.getName(), "to", name.trim()));
        }
        boolean newActive = !archived && active;
        if (s.isActive() != newActive) {
            diff.put("active", Map.of("from", s.isActive(), "to", newActive));
        }
        if (s.isArchived() != archived) {
            diff.put("archived", Map.of("from", s.isArchived(), "to", archived));
        }
        s.update(name.trim(), active, archived, clock.instant());
        repo.saveAndFlush(s);
        if (!diff.isEmpty()) {
            audit.record(actorId, archived && diff.containsKey("archived") ? "SERVICE_ARCHIVED" : "SERVICE_UPDATED", "SERVICE", id, diff);
        }
        return get(id);
    }
}
