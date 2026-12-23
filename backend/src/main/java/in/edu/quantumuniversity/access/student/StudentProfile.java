package in.edu.quantumuniversity.access.student;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;
import org.hibernate.annotations.DynamicUpdate;

/** Minimal student record (LLD p.8). qr_epoch is only changed atomically through SQL. */
@Entity
@Table(name = "student_profile")
@DynamicUpdate
public class StudentProfile {
    @Id
    @Column(name = "account_id")
    private UUID accountId;
    @Column(nullable = false, updatable = false, length = 12)
    private String role = "STUDENT";
    @Column(name = "student_id", nullable = false, length = 32)
    private String studentId;
    @Column(name = "full_name", nullable = false, length = 150)
    private String fullName;
    @Column(length = 254)
    private String email;
    @Column(length = 24)
    private String mobile;
    @Column(name = "photo_key")
    private String photoKey;
    @Column(name = "qr_epoch", insertable = false, updatable = false)
    private Integer qrEpoch;

    protected StudentProfile() {}

    public StudentProfile(UUID accountId, String studentId, String fullName, String email, String mobile) {
        this.accountId = accountId;
        this.studentId = studentId;
        this.fullName = fullName;
        this.email = email;
        this.mobile = mobile;
    }

    public UUID getAccountId() { return accountId; }
    public String getStudentId() { return studentId; }
    public String getFullName() { return fullName; }
    public String getEmail() { return email; }
    public String getMobile() { return mobile; }
    public String getPhotoKey() { return photoKey; }

    public void update(String studentId, String fullName, String email, String mobile) {
        this.studentId = studentId;
        this.fullName = fullName;
        this.email = email;
        this.mobile = mobile;
    }

    public void setPhotoKey(String photoKey) {
        this.photoKey = photoKey;
    }
}
