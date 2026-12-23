package in.edu.quantumuniversity.access.student;

import com.fasterxml.jackson.annotation.JsonInclude;
import in.edu.quantumuniversity.access.catalog.EntitlementDtos;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class StudentDtos {
    private StudentDtos() {}

    public record StudentSummary(UUID accountId, String studentId, String fullName, String status, String email,
                                 String mobile, boolean hasPhoto, List<String> services) {}

    public record StudentDetail(UUID accountId, String studentId, String fullName, String email, String mobile,
                                String status, boolean hasPhoto, boolean mustChangePassword, long version,
                                Instant createdAt, Instant updatedAt, List<EntitlementDtos.Assignment> services) {}

    /** Full replacement of the editable fields (role is never editable). */
    public record StudentForm(@NotBlank @Size(max = 32) String studentId, @NotBlank @Size(max = 150) String fullName,
                              @Size(max = 254) String email, @Size(max = 24) String mobile, String status) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CreatedWithCredential<T>(T record, String loginId, String temporaryPassword) {}

    public record TemporaryCredential(String loginId, String temporaryPassword) {}
}
