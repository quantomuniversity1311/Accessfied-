package in.edu.quantumuniversity.access.schedule;

import com.fasterxml.jackson.annotation.JsonInclude;
import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import in.edu.quantumuniversity.access.auth.Role;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.time.Campus;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read models for GET /me/services: assigned services, today's sessions and (students) remaining usage. */
@Service
public class ServiceStatusService {
    private final JdbcClient jdbc;
    private final SessionResolver resolver;
    private final Clock clock;

    public ServiceStatusService(JdbcClient jdbc, SessionResolver resolver, Clock clock) {
        this.jdbc = jdbc;
        this.resolver = resolver;
        this.clock = clock;
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SessionStatus(UUID instanceId, String name, Instant startsAt, Instant endsAt, String state,
                                Integer used, Integer max, Integer remaining, Instant lastGrantedAt) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ServiceStatus(UUID id, String code, String name, String availability, PolicyMode mode,
                                Integer dailyLimit, Instant validFrom, Instant validTo,
                                SessionStatus current, SessionStatus next, List<SessionStatus> today,
                                Long grantedToday, Long deniedToday) {}

    public record ServicesResponse(Instant serverTime, String timezone, List<ServiceStatus> services) {}

    public record SessionsResponse(Instant serverTime, LocalDate date, UUID serviceId, List<SessionStatus> sessions) {}

    private record Assigned(UUID id, String code, String name, boolean active, boolean enabled, Instant from, Instant to) {}

    private List<Assigned> assigned(AccountPrincipal p, Instant now) {
        String table = p.is(Role.STUDENT) ? "student_entitlement" : "staff_entitlement";
        String col = p.is(Role.STUDENT) ? "student_id" : "staff_id";
        // Students see current or upcoming assignments (including disabled ones, so the app can explain them);
        // staff see only services they may currently scan for.
        String extra = p.is(Role.STUDENT) ? "(e.valid_to is null or e.valid_to > :now)"
                : "e.enabled and e.valid_from <= :now and (e.valid_to is null or e.valid_to > :now)";
        return jdbc.sql("select s.id, s.code, s.name, s.active, e.enabled, e.valid_from, e.valid_to from " + table
                        + " e join service s on s.id = e.service_id where e." + col + " = :me and s.archived_at is null and " + extra
                        + " order by s.name")
                .param("me", p.accountId()).param("now", Timestamp.from(now))
                .query((rs, n) -> new Assigned(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getBoolean(4),
                        rs.getBoolean(5), rs.getTimestamp(6).toInstant(), rs.getTimestamp(7) == null ? null : rs.getTimestamp(7).toInstant()))
                .list();
    }

    @Transactional(readOnly = true)
    public ServicesResponse forCaller(AccountPrincipal p) {
        if (!(p.is(Role.STUDENT) || p.is(Role.STAFF))) {
            throw ApiException.forbidden("FORBIDDEN", "Only students and staff have assigned services");
        }
        Instant now = clock.instant();
        LocalDate today = Campus.dateOf(now);
        List<ServiceStatus> out = new ArrayList<>();
        for (Assigned a : assigned(p, now)) {
            String availability;
            if (!a.active()) availability = "SERVICE_PAUSED";
            else if (!a.enabled()) availability = "ASSIGNMENT_DISABLED";
            else if (a.from().isAfter(now)) availability = "NOT_YET_VALID";
            else availability = "ACTIVE";
            PolicyMode mode = null;
            Integer daily = null;
            var rev = jdbc.sql("""
                    select p.mode, p.daily_limit from policy_revision p where p.service_id = ? and p.status = 'PUBLISHED'
                    and p.effective_date <= ? order by p.effective_date desc limit 1
                    """).params(a.id(), java.sql.Date.valueOf(today))
                    .query((rs, n) -> new Object[] {PolicyMode.valueOf(rs.getString(1)), rs.getObject(2)}).optional();
            if (rev.isPresent()) {
                mode = (PolicyMode) rev.get()[0];
                daily = (Integer) rev.get()[1];
            }
            List<SessionStatus> sessions = sessions(p, a.id(), today, now, true);
            SessionStatus current = sessions.stream().filter(s -> !s.startsAt().isAfter(now) && now.isBefore(s.endsAt())).findFirst().orElse(null);
            SessionStatus next = sessions.stream().filter(s -> s.startsAt().isAfter(now)).findFirst()
                    .orElseGet(() -> sessions(p, a.id(), today.plusDays(1), now, false).stream()
                            .filter(s -> s.startsAt().isAfter(now)).findFirst().orElse(null));
            List<SessionStatus> todays = sessions.stream()
                    .filter(s -> Campus.dateOf(s.startsAt()).equals(today) || (current != null && s.instanceId().equals(current.instanceId())))
                    .toList();
            Long granted = null;
            Long denied = null;
            if (p.is(Role.STAFF)) {
                Timestamp start = Timestamp.from(Campus.startOfDay(today));
                Map<String, Long> counts = new HashMap<>();
                jdbc.sql("select decision, count(*) from scan_attempt where staff_id = ? and service_id = ? and scanned_at >= ? group by decision")
                        .params(p.accountId(), a.id(), start)
                        .query((rs, n) -> Map.entry(rs.getString(1), rs.getLong(2))).list()
                        .forEach(e -> counts.put(e.getKey(), e.getValue()));
                granted = counts.getOrDefault("GRANTED", 0L);
                denied = counts.getOrDefault("DENIED", 0L);
            }
            out.add(new ServiceStatus(a.id(), a.code(), a.name(), availability, mode, daily, a.from(), a.to(),
                    current, next, todays, granted, denied));
        }
        return new ServicesResponse(now, Campus.ZONE.getId(), out);
    }

    @Transactional(readOnly = true)
    public SessionsResponse sessionsFor(AccountPrincipal p, UUID serviceId, LocalDate date) {
        Instant now = clock.instant();
        if (assigned(p, now).stream().noneMatch(a -> a.id().equals(serviceId))) {
            // Object-level access control: no information about services the caller isn't assigned to.
            throw ApiException.notFound("Service");
        }
        LocalDate d = date == null ? Campus.dateOf(now) : date;
        List<SessionStatus> list = sessions(p, serviceId, d, now, false).stream()
                .filter(s -> Campus.dateOf(s.startsAt()).equals(d) || s.startsAt().isBefore(Campus.startOfDay(d))).toList();
        return new SessionsResponse(now, d, serviceId, list);
    }

    /** Sessions of the service day {@code d} (plus the previous day's overnight sessions when requested). */
    private List<SessionStatus> sessions(AccountPrincipal p, UUID serviceId, LocalDate d, Instant now, boolean includeOvernight) {
        List<SessionResolver.Instance> instances = resolver.instances(serviceId, includeOvernight ? d.minusDays(1) : d, d);
        List<SessionStatus> out = new ArrayList<>();
        for (SessionResolver.Instance i : instances) {
            if (!i.serviceDate().equals(d) && !i.endsAt().isAfter(now)) continue;
            SessionResolver.Window w = resolver.window(i).orElse(null);
            Integer max = w == null ? null : w.maxScans();
            Integer used = null;
            Integer remaining = null;
            Instant last = null;
            boolean ended = !i.endsAt().isAfter(now);
            boolean started = !i.startsAt().isAfter(now);
            String state;
            if (p.is(Role.STUDENT) && w != null) {
                used = resolver.used(p.accountId(), w.id());
                last = resolver.lastGranted(p.accountId(), w.id()).orElse(null);
                remaining = max == null ? null : Math.max(0, max - used);
                boolean exhausted = max != null && used >= max;
                if (ended) state = used > 0 ? "USED" : "CLOSED";
                else if (started) state = exhausted ? "USED" : "OPEN";
                else state = exhausted ? "USED" : "UPCOMING";
            } else {
                state = ended ? "CLOSED" : started ? "OPEN" : "UPCOMING";
            }
            out.add(new SessionStatus(i.id(), i.name(), i.startsAt(), i.endsAt(), state, used, max, remaining, last));
        }
        return out;
    }
}
