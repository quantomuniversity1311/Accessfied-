package in.edu.quantumuniversity.access.schedule;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalTime;
import java.util.UUID;

@Entity
@Table(name = "session_rule")
public class SessionRule {
    @Id
    private UUID id;
    @Column(name = "revision_id", nullable = false, updatable = false)
    private UUID revisionId;
    @Column(nullable = false, length = 80)
    private String name;
    @Column(nullable = false)
    private short weekday;
    @Column(name = "start_local", nullable = false)
    private LocalTime startLocal;
    @Column(name = "end_local", nullable = false)
    private LocalTime endLocal;
    @Column(name = "end_next_day", nullable = false)
    private boolean endNextDay;
    @Column(name = "session_limit")
    private Integer sessionLimit;

    protected SessionRule() {}

    public SessionRule(UUID id, UUID revisionId, RuleSpec spec) {
        this.id = id;
        this.revisionId = revisionId;
        this.name = spec.name();
        this.weekday = (short) spec.weekday();
        this.startLocal = spec.start();
        this.endLocal = spec.end();
        this.endNextDay = spec.endNextDay();
        this.sessionLimit = spec.sessionLimit();
    }

    public UUID getId() { return id; }
    public UUID getRevisionId() { return revisionId; }

    public RuleSpec spec() {
        return new RuleSpec(name, weekday, startLocal, endLocal, endNextDay, sessionLimit);
    }
}
