package in.edu.quantumuniversity.access.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

@Entity
@Table(name = "account")
public class Account {
    @Id
    private UUID id;

    @Column(name = "login_id", nullable = false, length = 64)
    private String loginId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 12)
    private Role role;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private AccountStatus status;

    @Column(name = "must_change_password", nullable = false)
    private boolean mustChangePassword;

    @Column(name = "auth_version", nullable = false)
    private int authVersion;

    @Version
    private Long version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Account() {}

    public Account(UUID id, String loginId, Role role, String passwordHash, AccountStatus status,
                   boolean mustChangePassword, Instant now) {
        this.id = id;
        this.loginId = normalizeLogin(loginId);
        this.role = role;
        this.passwordHash = passwordHash;
        this.status = status;
        this.mustChangePassword = mustChangePassword;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public static String normalizeLogin(String raw) {
        return raw == null ? null : raw.trim().toLowerCase(Locale.ROOT);
    }

    public UUID getId() { return id; }
    public String getLoginId() { return loginId; }
    public Role getRole() { return role; }
    public String getPasswordHash() { return passwordHash; }
    public AccountStatus getStatus() { return status; }
    public boolean isMustChangePassword() { return mustChangePassword; }
    public int getAuthVersion() { return authVersion; }
    public Long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public boolean isActive() { return status == AccountStatus.ACTIVE; }

    public void setLoginId(String loginId, Instant now) {
        this.loginId = normalizeLogin(loginId);
        this.updatedAt = now;
    }

    /** Sets a new password hash; invalidates every outstanding access token via auth_version. */
    public void changePassword(String hash, boolean mustChange, Instant now) {
        this.passwordHash = hash;
        this.mustChangePassword = mustChange;
        this.authVersion++;
        this.updatedAt = now;
    }

    public void setStatus(AccountStatus status, Instant now) {
        if (this.status != status) {
            this.status = status;
            this.authVersion++;
            this.updatedAt = now;
        }
    }

    public void touch(Instant now) {
        this.updatedAt = now;
    }
}
