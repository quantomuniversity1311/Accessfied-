package in.edu.quantumuniversity.access.staff;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;
import org.hibernate.annotations.DynamicUpdate;

@Entity
@Table(name = "staff_profile")
@DynamicUpdate
public class StaffProfile {
    @Id
    @Column(name = "account_id")
    private UUID accountId;
    @Column(nullable = false, updatable = false, length = 12)
    private String role = "STAFF";
    @Column(name = "staff_id", nullable = false, length = 32)
    private String staffId;
    @Column(name = "full_name", nullable = false, length = 150)
    private String fullName;
    @Column(length = 254)
    private String email;
    @Column(length = 24)
    private String mobile;

    protected StaffProfile() {}

    public StaffProfile(UUID accountId, String staffId, String fullName, String email, String mobile) {
        this.accountId = accountId;
        this.staffId = staffId;
        this.fullName = fullName;
        this.email = email;
        this.mobile = mobile;
    }

    public UUID getAccountId() { return accountId; }
    public String getStaffId() { return staffId; }
    public String getFullName() { return fullName; }
    public String getEmail() { return email; }
    public String getMobile() { return mobile; }

    public void update(String staffId, String fullName, String email, String mobile) {
        this.staffId = staffId;
        this.fullName = fullName;
        this.email = email;
        this.mobile = mobile;
    }
}
