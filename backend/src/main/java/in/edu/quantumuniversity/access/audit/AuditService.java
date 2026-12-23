package in.edu.quantumuniversity.access.audit;

import in.edu.quantumuniversity.access.common.json.Json;
import in.edu.quantumuniversity.access.common.web.CorrelationIdFilter;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Append-only administrative audit (LLD p.17). Always called inside the caller's transaction so the
 * audit row commits or rolls back together with the change it describes. Never pass passwords,
 * tokens or unnecessary contact data in the diff.
 */
@Service
public class AuditService {
    private final JdbcClient jdbc;
    private final Json json;
    private final Clock clock;

    public AuditService(JdbcClient jdbc, Json json, Clock clock) {
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(UUID actorId, String action, String entityType, UUID entityId, Map<String, ?> safeDiff) {
        jdbc.sql("""
                insert into audit_event (id, actor_id, action, entity_type, entity_id, at, safe_diff, correlation_id)
                values (?, ?, ?, ?, ?, ?, cast(? as jsonb), ?)
                """)
                .params(UUID.randomUUID(), actorId, action, entityType, entityId, Timestamp.from(clock.instant()),
                        safeDiff == null ? null : json.write(safeDiff), CorrelationIdFilter.currentUuid())
                .update();
    }
}
