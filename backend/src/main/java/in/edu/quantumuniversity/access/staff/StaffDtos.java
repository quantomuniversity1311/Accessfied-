package in.edu.quantumuniversity.access.staff;

import in.edu.quantumuniversity.access.catalog.EntitlementDtos;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class StaffDtos {
    private StaffDtos() {}

    public record StaffSummary(UUID accountId, String staffId, String fullName, String status, String email, String mobile,
                               List<String> services, long scansToday) {}

    public record StaffDetail(UUID accountId, String staffId, String fullName, String email, String mobile, String status,
                              boolean mustChangePassword, long version, Instant createdAt, Instant updatedAt,
                              List<EntitlementDtos.Assignment> services) {}

    public record StaffForm(@NotBlank @Size(max = 32) String staffId, @NotBlank @Size(max = 150) String fullName,
                            @Size(max = 254) String email, @Size(max = 24) String mobile, String status) {}
}
