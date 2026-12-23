package in.edu.quantumuniversity.access.schedule;

import in.edu.quantumuniversity.access.common.config.QaProperties;
import in.edu.quantumuniversity.access.common.time.Campus;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Generates the next N campus service days with their immutable session instances and quota windows,
 * using the latest published revision effective on each date (LLD p.10 step 3). Idempotent: unique keys
 * guard every row. Only future, unstarted days are rebuilt; today and past days are never changed.
 * Callers must hold the service row lock FOR UPDATE.
 */
@Component
public class Materializer {
    private static final Logger log = LoggerFactory.getLogger(Materializer.class);
    private final JdbcClient jdbc;
    private final Clock clock;
    private final int days;

    public Materializer(JdbcClient jdbc, Clock clock, QaProperties props) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.days = props.materializeDays() > 0 ? props.materializeDays() : 14;
    }

    record Rev(UUID id, PolicyMode mode, Integer dailyLimit) {}

    record Rule(UUID id, RuleSpec spec) {}

    @Transactional(propagation = Propagation.MANDATORY)
    public int materialize(UUID serviceId) {
        LocalDate today = Campus.today(clock);
        int created = 0;
        for (int i = 0; i < days; i++) {
            LocalDate d = today.plusDays(i);
            Optional<Rev> rev = revisionFor(serviceId, d);
            Optional<UUID[]> existing = jdbc.sql("select id, revision_id from service_day where service_id = ? and service_date = ?")
                    .params(serviceId, Date.valueOf(d))
                    .query((rs, n) -> new UUID[] {rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)})
                    .optional();
            if (existing.isPresent()) {
                boolean same = rev.isPresent() && rev.get().id().equals(existing.get()[1]);
                if (same || !d.isAfter(today)) {
                    continue; // up to date, or active/past and therefore immutable
                }
                deleteDay(existing.get()[0]);
            }
            if (rev.isEmpty()) {
                continue;
            }
            generate(serviceId, d, rev.get());
            created++;
        }
        if (created > 0) {
            log.info("Materialized {} service day(s) for service {}", created, serviceId);
        }
        return created;
    }

    Optional<Rev> revisionFor(UUID serviceId, LocalDate date) {
        return jdbc.sql("""
                select id, mode, daily_limit from policy_revision
                where service_id = ? and status = 'PUBLISHED' and effective_date <= ?
                order by effective_date desc limit 1
                """)
                .params(serviceId, Date.valueOf(date))
                .query((rs, n) -> new Rev(rs.getObject(1, UUID.class), PolicyMode.valueOf(rs.getString(2)), (Integer) rs.getObject(3)))
                .optional();
    }

    List<Rule> rules(UUID revisionId, int weekday) {
        return jdbc.sql("select id, name, weekday, start_local, end_local, end_next_day, session_limit from session_rule where revision_id = ? and weekday = ? order by start_local")
                .params(revisionId, weekday)
                .query((rs, n) -> new Rule(rs.getObject(1, UUID.class), new RuleSpec(rs.getString(2), rs.getInt(3),
                        rs.getObject(4, LocalTime.class), rs.getObject(5, LocalTime.class), rs.getBoolean(6), (Integer) rs.getObject(7))))
                .list();
    }

    private void deleteDay(UUID dayId) {
        jdbc.sql("delete from quota_window where service_day_id = ?").param(dayId).update();
        jdbc.sql("delete from session_instance where service_day_id = ?").param(dayId).update();
        jdbc.sql("delete from service_day where id = ?").param(dayId).update();
    }

    private void generate(UUID serviceId, LocalDate d, Rev rev) {
        UUID dayId = UUID.randomUUID();
        int inserted = jdbc.sql("insert into service_day (id, service_id, service_date, revision_id, created_at) values (?,?,?,?,?) on conflict do nothing")
                .params(dayId, serviceId, Date.valueOf(d), rev.id(), Timestamp.from(clock.instant()))
                .update();
        if (inserted == 0) {
            return;
        }
        List<Rule> rules = rules(rev.id(), d.getDayOfWeek().getValue());
        for (Rule r : rules) {
            UUID instanceId = UUID.randomUUID();
            jdbc.sql("insert into session_instance (id, service_day_id, rule_id, name_snapshot, starts_at, ends_at) values (?,?,?,?,?,?)")
                    .params(instanceId, dayId, r.id(), r.spec().name(), Timestamp.from(r.spec().startsOn(d)), Timestamp.from(r.spec().endsOn(d)))
                    .update();
            if (rev.mode() != PolicyMode.DAILY) {
                jdbc.sql("insert into quota_window (id, service_day_id, session_instance_id, mode, max_scans) values (?,?,?,?,?)")
                        .params(UUID.randomUUID(), dayId, instanceId, rev.mode().name(),
                                rev.mode() == PolicyMode.SESSION ? r.spec().sessionLimit() : null)
                        .update();
            }
        }
        if (rev.mode() == PolicyMode.DAILY && !rules.isEmpty()) {
            jdbc.sql("insert into quota_window (id, service_day_id, session_instance_id, mode, max_scans) values (?,?,null,'DAILY',?)")
                    .params(UUID.randomUUID(), dayId, rev.dailyLimit())
                    .update();
        }
    }
}
