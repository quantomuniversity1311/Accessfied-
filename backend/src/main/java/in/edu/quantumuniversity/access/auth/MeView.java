package in.edu.quantumuniversity.access.auth;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record MeView(
        UUID accountId,
        String role,
        String loginId,
        String status,
        boolean mustChangePassword,
        Profile profile,
        Instant serverTime) {

    /** Minimal identity: student_id or staff_id, name and optional contact (LLD p.7). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Profile(String id, String fullName, String email, String mobile, Boolean hasPhoto) {}
}
