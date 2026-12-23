package in.edu.quantumuniversity.access.report;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import in.edu.quantumuniversity.access.auth.Role;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.web.CursorPage;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me")
@Tag(name = "Student and staff")
public class MyScansController {
    private final ReportService reports;

    public MyScansController(ReportService reports) {
        this.reports = reports;
    }

    /** Students: their own attempts. Staff: attempts they performed (searchable by student name or ID). */
    @GetMapping("/scans")
    @Operation(summary = "Own scan history with date/service/decision filters and a stable cursor")
    public ResponseEntity<CursorPage<ReportService.ScanRow>> scans(@AuthenticationPrincipal AccountPrincipal p,
                                                                   @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                                   @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                                                   @RequestParam(required = false) UUID serviceId,
                                                                   @RequestParam(required = false) String decision,
                                                                   @RequestParam(required = false) String q,
                                                                   @RequestParam(required = false) String cursor,
                                                                   @RequestParam(defaultValue = "30") int limit) {
        if (limit < 1 || limit > 100) throw ApiException.badRequest("1 <= limit <= 100");
        if (q != null && q.length() > 100) throw ApiException.badRequest("Search is too long");
        ReportService.ScanFilter f;
        if (p.is(Role.STUDENT)) {
            f = new ReportService.ScanFilter(from, to, serviceId, null, null, null, decision, null, p.accountId(), null, null);
        } else if (p.is(Role.STAFF)) {
            f = new ReportService.ScanFilter(from, to, serviceId, null, null, null, decision, null, null, p.accountId(), q);
        } else {
            throw ApiException.forbidden("FORBIDDEN", "Use the admin reports");
        }
        CursorPage<ReportService.ScanRow> page = reports.scans(f, cursor, limit);
        if (p.is(Role.STUDENT)) {
            // Students don't need staff identities.
            page = new CursorPage<>(page.items().stream().map(r -> new ReportService.ScanRow(r.id(), r.scannedAt(), r.decision(),
                    r.reasonCode(), r.serviceId(), r.serviceName(), r.sessionName(), r.studentId(), r.studentName(), null, null,
                    r.usedAfter(), r.maxScans())).toList(), page.nextCursor());
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(page);
    }
}
