package in.edu.quantumuniversity.access.schedule;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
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
@RequestMapping("/api/v1/admin")
@Tag(name = "Admin: schedules")
public class PolicyAdminController {
    private final ScheduleService schedule;

    public PolicyAdminController(ScheduleService schedule) {
        this.schedule = schedule;
    }

    @GetMapping("/services/{id}/policies")
    public List<ScheduleDtos.RevisionView> list(@PathVariable UUID id) {
        return schedule.list(id);
    }

    @PostMapping("/services/{id}/policies")
    public ResponseEntity<ScheduleDtos.RevisionView> create(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                                            @Valid @RequestBody ScheduleDtos.PolicyRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(schedule.createDraft(p.accountId(), id, body));
    }

    @GetMapping("/policies/{id}")
    public ScheduleDtos.RevisionView get(@PathVariable UUID id) {
        return schedule.get(id);
    }

    @PatchMapping("/policies/{id}")
    public ScheduleDtos.RevisionView update(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                            @RequestHeader(value = "If-Match", required = false) String ifMatch,
                                            @Valid @RequestBody ScheduleDtos.PolicyRequest body) {
        return schedule.updateDraft(p.accountId(), id, ifMatch, body);
    }

    @DeleteMapping("/policies/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id) {
        schedule.deleteDraft(p.accountId(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/policies/{id}/publish")
    public ScheduleDtos.RevisionView publish(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                             @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        return schedule.publish(p.accountId(), id, ifMatch);
    }

    /** Dated sessions in campus dates; pass draftId to preview a draft as if it were published. */
    @GetMapping("/services/{id}/sessions")
    public ScheduleDtos.PreviewResponse sessions(@PathVariable UUID id,
                                                 @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                 @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                                 @RequestParam(required = false) UUID draftId) {
        return schedule.sessions(id, from, to, draftId);
    }
}
