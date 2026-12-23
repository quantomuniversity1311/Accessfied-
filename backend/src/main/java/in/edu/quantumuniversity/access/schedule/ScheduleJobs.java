package in.edu.quantumuniversity.access.schedule;

import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Keeps the rolling window of materialized service days filled: at startup and daily after campus midnight. */
@Component
@Order(100)
public class ScheduleJobs implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(ScheduleJobs.class);
    private final JdbcClient jdbc;
    private final Materializer materializer;
    private final TransactionTemplate tx;

    public ScheduleJobs(JdbcClient jdbc, Materializer materializer, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.materializer = materializer;
        this.tx = tx;
    }

    @Override
    public void run(ApplicationArguments args) {
        materializeAll();
    }

    @Scheduled(cron = "0 5 0 * * *", zone = "Asia/Kolkata")
    public void nightly() {
        materializeAll();
    }

    public void materializeAll() {
        List<UUID> ids = jdbc.sql("select id from service where archived_at is null order by id").query(UUID.class).list();
        for (UUID id : ids) {
            try {
                tx.executeWithoutResult(s -> {
                    jdbc.sql("select id from service where id = ? for update").param(id).query(UUID.class).single();
                    materializer.materialize(id);
                });
            } catch (RuntimeException e) {
                log.error("Materialization failed for service {}: {}", id, e.getMessage());
            }
        }
    }
}
