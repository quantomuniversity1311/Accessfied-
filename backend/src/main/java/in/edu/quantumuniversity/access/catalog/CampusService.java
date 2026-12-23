package in.edu.quantumuniversity.access.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.DynamicUpdate;

/** A generic, configurable university service (Mess, Transport, Parking, ...). */
@Entity
@Table(name = "service")
@DynamicUpdate
public class CampusService {
    @Id
    private UUID id;
    @Column(nullable = false, updatable = false, length = 32)
    private String code;
    @Column(nullable = false, length = 100)
    private String name;
    @Column(nullable = false)
    private boolean active;
    @Column(name = "archived_at")
    private Instant archivedAt;
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
    @Version
    private Long version;

    protected CampusService() {}

    public CampusService(UUID id, String code, String name, boolean active, Instant now) {
        this.id = id;
        this.code = code;
        this.name = name;
        this.active = active;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public UUID getId() { return id; }
    public String getCode() { return code; }
    public String getName() { return name; }
    public boolean isActive() { return active; }
    public Instant getArchivedAt() { return archivedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getVersion() { return version; }
    public boolean isArchived() { return archivedAt != null; }

    public void update(String name, boolean active, boolean archived, Instant now) {
        this.name = name;
        if (archived) {
            if (this.archivedAt == null) {
                this.archivedAt = now;
            }
            this.active = false;
        } else {
            this.archivedAt = null;
            this.active = active;
        }
        this.updatedAt = now;
    }
}
