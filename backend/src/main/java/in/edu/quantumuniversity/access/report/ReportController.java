package in.edu.quantumuniversity.access.report;

import in.edu.quantumuniversity.access.audit.AuditService;
import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.web.CursorPage;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/reports")
@Tag(name = "Admin: reports")
public class ReportController {
    private static final List<String> HEADER = List.of("Scanned at (IST)", "Decision", "Reason", "Service", "Session",
            "Student ID", "Student name", "Staff ID", "Staff name", "Used after", "Max scans");
    private static final java.time.format.DateTimeFormatter IST = java.time.format.DateTimeFormatter
            .ofPattern("yyyy-MM-dd HH:mm:ss").withZone(in.edu.quantumuniversity.access.common.time.Campus.ZONE);

    private final ReportService reports;
    private final AuditService audit;
    private final TransactionTemplate tx;

    public ReportController(ReportService reports, AuditService audit, TransactionTemplate tx) {
        this.reports = reports;
        this.audit = audit;
        this.tx = tx;
    }

    @GetMapping("/summary")
    public ReportService.Summary summary(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                         @RequestParam(required = false) UUID serviceId) {
        return reports.summary(from, to, serviceId);
    }

    @GetMapping("/scans")
    public CursorPage<ReportService.ScanRow> scans(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                   @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                                   @RequestParam(required = false) UUID serviceId,
                                                   @RequestParam(required = false) String session,
                                                   @RequestParam(required = false) String studentId,
                                                   @RequestParam(required = false) String staffId,
                                                   @RequestParam(required = false) String decision,
                                                   @RequestParam(required = false) String reasonCode,
                                                   @RequestParam(required = false) String cursor,
                                                   @RequestParam(defaultValue = "50") int limit) {
        if (limit < 1 || limit > 200) throw ApiException.badRequest("1 <= limit <= 200");
        return reports.scans(new ReportService.ScanFilter(from, to, serviceId, session, studentId, staffId, decision, reasonCode, null, null, null),
                cursor, limit);
    }

    @GetMapping("/scans/export")
    public ResponseEntity<byte[]> export(@AuthenticationPrincipal AccountPrincipal p,
                                         @RequestParam(defaultValue = "csv") String format,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                         @RequestParam(required = false) UUID serviceId,
                                         @RequestParam(required = false) String session,
                                         @RequestParam(required = false) String studentId,
                                         @RequestParam(required = false) String staffId,
                                         @RequestParam(required = false) String decision,
                                         @RequestParam(required = false) String reasonCode) throws IOException {
        boolean xlsx = "xlsx".equalsIgnoreCase(format);
        if (!xlsx && !"csv".equalsIgnoreCase(format)) throw ApiException.badRequest("format must be csv or xlsx");
        ReportService.ScanFilter f = new ReportService.ScanFilter(from, to, serviceId, session, studentId, staffId, decision, reasonCode, null, null, null);
        ReportService.Range range = reports.range(from, to);
        List<ReportService.ScanRow> rows = reports.exportRows(f);
        List<List<String>> table = rows.stream().map(r -> List.of(IST.format(r.scannedAt()), r.decision(), r.reasonCode(),
                n(r.serviceName()), n(r.sessionName()), n(r.studentId()), n(r.studentName()), n(r.staffId()), n(r.staffName()),
                r.usedAfter() == null ? "" : r.usedAfter().toString(), r.maxScans() == null ? "" : r.maxScans().toString())).toList();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        if (xlsx) Spreadsheet.xlsx(out, "Scans", HEADER, table);
        else Spreadsheet.csv(out, HEADER, table);
        Map<String, Object> diff = new LinkedHashMap<>();
        diff.put("format", xlsx ? "xlsx" : "csv");
        diff.put("from", range.from().toString());
        diff.put("to", range.to().toString());
        diff.put("rows", rows.size());
        if (serviceId != null) diff.put("serviceId", serviceId.toString());
        if (decision != null) diff.put("decision", decision);
        tx.executeWithoutResult(s -> audit.record(p.accountId(), "REPORT_EXPORTED", "REPORT", null, diff));
        String name = "scans_" + range.from() + "_" + range.to() + (xlsx ? ".xlsx" : ".csv");
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString())
                .contentType(xlsx ? MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                        : MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(out.toByteArray());
    }

    private static String n(String s) {
        return s == null ? "" : s;
    }
}
