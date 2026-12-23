package in.edu.quantumuniversity.access.schedule;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.DynamicUpdate;

@Entity
@Table(name = "policy_revision")
@DynamicUpdate
public class PolicyRevision {
    @Id
    private UUID id;
    @Column(name = "service_id", nullable = false, updatable = false)
    private UUID serviceId;
    @Column(name = "revision_no", nullable = false, updatable = false)
    private int revisionNo;
    @Column(name = "effective_date", nullable = false)
    private LocalDate effectiveDate;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private PolicyMode mode;
    @Column(name = "daily_limit")
    private Integer dailyLimit;
    @Column(nullable = false, length = 12)
    private String status;
    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    @Column(name = "published_at")
    private Instant publishedAt;
    @Version
    private Long version;

    protected PolicyRevision() {}

    public PolicyRevision(UUID id, UUID serviceId, int revisionNo, LocalDate effectiveDate, PolicyMode mode, Integer dailyLimit,
                          UUID createdBy, Instant now) {
        this.id = id;
        this.serviceId = serviceId;
        this.revisionNo = revisionNo;
        this.effectiveDate = effectiveDate;
        this.mode = mode;
        this.dailyLimit = dailyLimit;
        this.status = "DRAFT";
        this.createdBy = createdBy;
        this.createdAt = now;
    }

    public UUID getId() { return id; }
    public UUID getServiceId() { return serviceId; }
    public int getRevisionNo() { return revisionNo; }
    public LocalDate getEffectiveDate() { return effectiveDate; }
    public PolicyMode getMode() { return mode; }
    public Integer getDailyLimit() { return dailyLimit; }
    public String getStatus() { return status; }
    public UUID getCreatedBy() { return createdBy; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getPublishedAt() { return publishedAt; }
    public Long getVersion() { return version; }
    public boolean isDraft() { return "DRAFT".equals(status); }

    public void edit(LocalDate effectiveDate, PolicyMode mode, Integer dailyLimit) {
        this.effectiveDate = effectiveDate;
        this.mode = mode;
        this.dailyLimit = dailyLimit;
    }

    public void publish(Instant now) {
        this.status = "PUBLISHED";
        this.publishedAt = now;
    }
}
