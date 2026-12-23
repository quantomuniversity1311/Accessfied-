package in.edu.quantumuniversity.access.catalog;

import java.time.Instant;
import java.util.UUID;

public final class EntitlementDtos {
    private EntitlementDtos() {}

    /** PUT body: idempotent replacement of one account/service assignment. */
    public record AssignmentRequest(boolean enabled, Instant validFrom, Instant validTo) {}

    public record Assignment(UUID serviceId, String serviceCode, String serviceName, boolean serviceActive,
                             boolean enabled, Instant validFrom, Instant validTo, boolean current) {}
}
