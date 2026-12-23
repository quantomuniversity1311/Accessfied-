package in.edu.quantumuniversity.access.staff;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import in.edu.quantumuniversity.access.catalog.EntitlementDtos;
import in.edu.quantumuniversity.access.catalog.EntitlementService;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.web.PageResponse;
import in.edu.quantumuniversity.access.student.StudentDtos;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/staff")
@Tag(name = "Admin: staff")
public class StaffAdminController {
    private final StaffAdminService staff;
    private final EntitlementService entitlements;

    public StaffAdminController(StaffAdminService staff, EntitlementService entitlements) {
        this.staff = staff;
        this.entitlements = entitlements;
    }

    @GetMapping
    public PageResponse<StaffDtos.StaffSummary> list(@RequestParam(required = false) String q,
                                                     @RequestParam(required = false) String status,
                                                     @RequestParam(required = false) UUID serviceId,
                                                     @RequestParam(defaultValue = "0") int page,
                                                     @RequestParam(defaultValue = "25") int size) {
        if (page < 0 || size < 1 || size > 200) throw ApiException.badRequest("page >= 0 and 1 <= size <= 200");
        if (q != null && q.length() > 100) throw ApiException.badRequest("Search is too long");
        return staff.list(q, status, serviceId, page, size);
    }

    @PostMapping
    public ResponseEntity<StudentDtos.CreatedWithCredential<StaffDtos.StaffDetail>> create(
            @AuthenticationPrincipal AccountPrincipal p, @Valid @RequestBody StaffDtos.StaffForm body) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(staff.create(p.accountId(), body));
    }

    @GetMapping("/{id}")
    public StaffDtos.StaffDetail get(@PathVariable UUID id) {
        return staff.get(id);
    }

    @PatchMapping("/{id}")
    public StaffDtos.StaffDetail update(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                        @RequestHeader(value = "If-Match", required = false) String ifMatch,
                                        @Valid @RequestBody StaffDtos.StaffForm body) {
        return staff.update(p.accountId(), id, ifMatch, body);
    }

    @PostMapping("/{id}/reset-password")
    public ResponseEntity<StudentDtos.TemporaryCredential> resetPassword(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(staff.resetPassword(p.accountId(), id));
    }

    @PutMapping("/{id}/services/{serviceId}")
    public EntitlementDtos.Assignment assign(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                             @PathVariable UUID serviceId, @RequestBody EntitlementDtos.AssignmentRequest body) {
        return entitlements.put(p.accountId(), EntitlementService.Kind.STAFF, id, serviceId, body);
    }
}
