package in.edu.quantumuniversity.access.schedule;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me")
@Tag(name = "Student and staff")
public class MeServicesController {
    private final ServiceStatusService status;

    public MeServicesController(ServiceStatusService status) {
        this.status = status;
    }

    @GetMapping("/services")
    @Operation(summary = "Currently relevant assigned services, effective rule and session status")
    public ResponseEntity<ServiceStatusService.ServicesResponse> services(@AuthenticationPrincipal AccountPrincipal p) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(status.forCaller(p));
    }

    @GetMapping("/services/{id}/sessions")
    @Operation(summary = "Dated sessions of an assigned service; usage is included only for students")
    public ResponseEntity<ServiceStatusService.SessionsResponse> sessions(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(status.sessionsFor(p, id, date));
    }
}
