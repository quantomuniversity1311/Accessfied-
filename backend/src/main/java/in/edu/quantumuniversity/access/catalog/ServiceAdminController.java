package in.edu.quantumuniversity.access.catalog;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/services")
@Tag(name = "Admin: services")
public class ServiceAdminController {
    private final CatalogService catalog;
    private final EntitlementService entitlements;

    public ServiceAdminController(CatalogService catalog, EntitlementService entitlements) {
        this.catalog = catalog;
        this.entitlements = entitlements;
    }

    public record CreateServiceRequest(@NotBlank @Size(max = 32) String code, @NotBlank @Size(max = 100) String name, Boolean active) {}

    public record UpdateServiceRequest(@NotBlank @Size(max = 100) String name, boolean active, boolean archived) {}

    public record BulkAssignmentRequest(@NotNull UUID requestId, @NotNull EntitlementService.BulkAction action,
                                        @NotEmpty @Size(max = 5000) List<@NotBlank @Size(max = 32) String> studentIds,
                                        Instant validFrom, Instant validTo) {}

    @GetMapping
    public List<CatalogService.ServiceSummary> list(@RequestParam(defaultValue = "false") boolean includeArchived) {
        return catalog.list(includeArchived);
    }

    @PostMapping
    public ResponseEntity<CatalogService.ServiceSummary> create(@AuthenticationPrincipal AccountPrincipal p,
                                                                @Valid @RequestBody CreateServiceRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(catalog.create(p.accountId(), body.code(), body.name(), body.active() == null || body.active()));
    }

    @GetMapping("/{id}")
    public CatalogService.ServiceSummary get(@PathVariable UUID id) {
        return catalog.get(id);
    }

    @PatchMapping("/{id}")
    public CatalogService.ServiceSummary update(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                                @RequestHeader(value = "If-Match", required = false) String ifMatch,
                                                @Valid @RequestBody UpdateServiceRequest body) {
        return catalog.update(p.accountId(), id, ifMatch, body.name(), body.active(), body.archived());
    }

    @PostMapping("/{id}/student-assignments/bulk")
    public EntitlementService.BulkResult bulk(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                              @Valid @RequestBody BulkAssignmentRequest body) {
        return entitlements.bulkStudents(p.accountId(), body.requestId(), id, body.action(), body.studentIds(),
                body.validFrom(), body.validTo());
    }
}
