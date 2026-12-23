package in.edu.quantumuniversity.access.schedule;

import in.edu.quantumuniversity.access.common.time.Campus;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * resolve(serviceId, serverInstant): exactly one active session (start <= now < end) across the current
 * and preceding campus dates; fails closed when configuration is missing or ambiguous (LLD p.10 step 4).
 */
@Component
public class SessionResolver {
    private final JdbcClient jdbc;

    public SessionResolver(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public enum Status { ACTIVE, CLOSED, UNAVAILABLE }

    public record Instance(UUID id, String name, Instant startsAt, Instant endsAt, UUID serviceDayId, LocalDate serviceDate) {}

    public record Window(UUID id, PolicyMode mode, Integer maxScans) {}

    public record Resolution(Status status, Instance active, Window window, Instance next, Instance previous) {}

    public List<Instance> instances(UUID serviceId, LocalDate from, LocalDate to) {
        return jdbc.sql("""
                select si.id, si.name_snapshot, si.starts_at, si.ends_at, sd.id, sd.service_date
                from session_instance si join service_day sd on sd.id = si.service_day_id
                where sd.service_id = ? and sd.service_date between ? and ?
                order by si.starts_at, si.id
                """)
                .params(serviceId, Date.valueOf(from), Date.valueOf(to))
                .query((rs, n) -> new Instance(rs.getObject(1, UUID.class), rs.getString(2), rs.getTimestamp(3).toInstant(),
                        rs.getTimestamp(4).toInstant(), rs.getObject(5, UUID.class), rs.getDate(6).toLocalDate()))
                .list();
    }

    public Resolution resolve(UUID serviceId, Instant now) {
        LocalDate today = Campus.dateOf(now);
        List<Instance> all = instances(serviceId, today.minusDays(1), today.plusDays(1));
        List<Instance> active = all.stream().filter(i -> !i.startsAt().isAfter(now) && now.isBefore(i.endsAt())).toList();
        Instance next = all.stream().filter(i -> i.startsAt().isAfter(now)).findFirst().orElse(null);
        Instance previous = all.stream().filter(i -> !i.endsAt().isAfter(now)).reduce((a, b) -> b).orElse(null);
        if (active.size() > 1) {
            return new Resolution(Status.UNAVAILABLE, null, null, next, previous);
        }
        if (active.size() == 1) {
            Instance a = active.get(0);
            Optional<Window> w = window(a);
            return w.map(window -> new Resolution(Status.ACTIVE, a, window, next, previous))
                    .orElseGet(() -> new Resolution(Status.UNAVAILABLE, null, null, next, previous));
        }
        boolean dayExists = jdbc.sql("select exists (select 1 from service_day where service_id = ? and service_date = ?)")
                .params(serviceId, Date.valueOf(today)).query(Boolean.class).single();
        return new Resolution(dayExists ? Status.CLOSED : Status.UNAVAILABLE, null, null, next, previous);
    }

    /** SESSION/UNLIMITED: the instance's window. DAILY: the window of the instance's service day. */
    public Optional<Window> window(Instance instance) {
        List<Window> found = jdbc.sql("""
                select id, mode, max_scans from quota_window
                where session_instance_id = ? or (service_day_id = ? and session_instance_id is null)
                """)
                .params(instance.id(), instance.serviceDayId())
                .query((rs, n) -> new Window(rs.getObject(1, UUID.class), PolicyMode.valueOf(rs.getString(2)), (Integer) rs.getObject(3)))
                .list();
        return found.size() == 1 ? Optional.of(found.get(0)) : Optional.empty();
    }

    /** Usage of one student in a window, or 0. */
    public int used(UUID studentId, UUID windowId) {
        return jdbc.sql("select used_count from quota_counter where student_id = ? and window_id = ?")
                .params(studentId, windowId).query(Integer.class).optional().orElse(0);
    }

    public Optional<Instant> lastGranted(UUID studentId, UUID windowId) {
        return jdbc.sql("select last_granted_at from quota_counter where student_id = ? and window_id = ?")
                .params(studentId, windowId).query((rs, n) -> rs.getTimestamp(1))
                .list().stream().filter(java.util.Objects::nonNull).findFirst().map(Timestamp::toInstant);
    }
}
