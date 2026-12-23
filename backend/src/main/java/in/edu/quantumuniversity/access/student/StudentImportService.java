package in.edu.quantumuniversity.access.student;

import in.edu.quantumuniversity.access.audit.AuditService;
import in.edu.quantumuniversity.access.auth.Account;
import in.edu.quantumuniversity.access.auth.AccountRepository;
import in.edu.quantumuniversity.access.auth.AccountStatus;
import in.edu.quantumuniversity.access.auth.RefreshTokenService;
import in.edu.quantumuniversity.access.catalog.EntitlementService;
import in.edu.quantumuniversity.access.common.config.QaProperties;
import in.edu.quantumuniversity.access.common.crypto.Tokens;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.json.Json;
import in.edu.quantumuniversity.access.common.web.Contact;
import in.edu.quantumuniversity.access.report.Spreadsheet;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

/**
 * CSV/XLSX import (LLD p.17): preview (parse as data, validate, INSERT/UPDATE/ERROR counts) -> commit
 * (revalidate in one transaction; all-or-nothing) -> separate one-time credential issuance for new students.
 */
@Service
public class StudentImportService {
    private static final List<String> COLUMNS = List.of("student_id", "full_name", "email", "mobile", "status", "services");
    private static final int MAX_ERRORS = 200;

    private final JdbcClient jdbc;
    private final Json json;
    private final StudentAdminService students;
    private final AccountRepository accounts;
    private final EntitlementService entitlements;
    private final RefreshTokenService refresh;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final QaProperties props;
    private final Clock clock;

    public StudentImportService(JdbcClient jdbc, Json json, StudentAdminService students, AccountRepository accounts,
                                EntitlementService entitlements, RefreshTokenService refresh, PasswordEncoder encoder,
                                AuditService audit, QaProperties props, Clock clock) {
        this.jdbc = jdbc;
        this.json = json;
        this.students = students;
        this.accounts = accounts;
        this.entitlements = entitlements;
        this.refresh = refresh;
        this.encoder = encoder;
        this.audit = audit;
        this.props = props;
        this.clock = clock;
    }

    public record PlanRow(int row, String action, String studentId, String fullName, String email, String mobile,
                          String status, List<String> services) {}

    public record RowError(int row, String field, String message) {}

    public record Counts(int total, int insert, int update, int error) {}

    public record Preview(UUID jobId, String state, Counts counts, List<RowError> errors, List<PlanRow> sample) {}

    public record CommitResult(UUID jobId, int inserted, int updated, int assignmentsChanged) {}

    // ---------------------------------------------------------------- parsing

    List<Map<String, String>> parse(String filename, byte[] bytes) {
        String name = filename == null ? "" : filename.toLowerCase(Locale.ROOT);
        boolean zip = bytes.length > 3 && bytes[0] == 'P' && bytes[1] == 'K';
        try {
            if (name.endsWith(".xlsx")) {
                if (!zip) throw ApiException.unprocessable("INVALID_IMPORT", "The file isn't a valid .xlsx workbook", null);
                return parseXlsx(bytes);
            }
            if (name.endsWith(".csv")) {
                if (zip) throw ApiException.unprocessable("INVALID_IMPORT", "The file isn't a CSV text file", null);
                return parseCsv(bytes);
            }
        } catch (IOException | RuntimeException e) {
            if (e instanceof ApiException a) throw a;
            throw ApiException.unprocessable("INVALID_IMPORT", "The file couldn't be read", null);
        }
        throw ApiException.unprocessable("INVALID_IMPORT", "Upload a .csv or .xlsx file", null);
    }

    private static String norm(String header) {
        return header == null ? "" : header.replace("\uFEFF", "").trim().toLowerCase(Locale.ROOT).replace(' ', '_');
    }

    private List<Map<String, String>> parseCsv(byte[] bytes) throws IOException {
        List<Map<String, String>> out = new ArrayList<>();
        try (Reader r = new InputStreamReader(new ByteArrayInputStream(bytes), StandardCharsets.UTF_8);
             CSVParser parser = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).setIgnoreEmptyLines(true)
                     .setTrim(true).get().parse(r)) {
            Map<String, String> headerMap = new HashMap<>();
            parser.getHeaderNames().forEach(h -> headerMap.put(norm(h), h));
            requireHeaders(headerMap.keySet());
            for (CSVRecord rec : parser) {
                checkRows(out.size() + 1);
                Map<String, String> row = new HashMap<>();
                for (String col : COLUMNS) {
                    String h = headerMap.get(col);
                    row.put(col, h != null && rec.isMapped(h) && rec.isSet(h) ? rec.get(h) : null);
                }
                out.add(row);
            }
        }
        return out;
    }

    private List<Map<String, String>> parseXlsx(byte[] bytes) throws IOException {
        List<Map<String, String>> out = new ArrayList<>();
        DataFormatter fmt = new DataFormatter(Locale.ROOT);
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            Sheet sheet = wb.getSheetAt(0);
            Row header = sheet.getRow(sheet.getFirstRowNum());
            if (header == null) throw ApiException.unprocessable("INVALID_IMPORT", "The sheet is empty", null);
            Map<String, Integer> idx = new HashMap<>();
            for (int c = 0; c < header.getLastCellNum(); c++) {
                idx.put(norm(fmt.formatCellValue(header.getCell(c))), c);
            }
            requireHeaders(idx.keySet());
            for (int r = sheet.getFirstRowNum() + 1; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (row == null) continue;
                Map<String, String> m = new HashMap<>();
                boolean any = false;
                for (String col : COLUMNS) {
                    Integer c = idx.get(col);
                    // Formatted text, never formulas or numeric coercion: IDs keep leading zeros as typed.
                    String v = c == null || row.getCell(c) == null ? null : fmt.formatCellValue(row.getCell(c)).trim();
                    any |= v != null && !v.isEmpty();
                    m.put(col, v);
                }
                if (any) {
                    checkRows(out.size() + 1);
                    out.add(m);
                }
            }
        }
        return out;
    }

    private void requireHeaders(Set<String> headers) {
        if (!headers.contains("student_id") || !headers.contains("full_name")) {
            throw ApiException.unprocessable("INVALID_IMPORT", "The first row must include student_id and full_name columns", null);
        }
    }

    private void checkRows(int n) {
        if (n > props.importLimits().maxRows()) {
            throw ApiException.unprocessable("INVALID_IMPORT", "At most " + props.importLimits().maxRows() + " rows per import", null);
        }
    }

    // ---------------------------------------------------------------- preview

    @Transactional
    public Preview preview(UUID actorId, String filename, byte[] bytes) {
        if (bytes.length == 0) throw ApiException.unprocessable("INVALID_IMPORT", "The file is empty", null);
        if (bytes.length > props.importLimits().maxBytes()) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "PAYLOAD_TOO_LARGE", "Files must be at most 10 MB");
        }
        List<Map<String, String>> rows = parse(filename, bytes);
        if (rows.isEmpty()) throw ApiException.unprocessable("INVALID_IMPORT", "The file has no data rows", null);

        Map<String, UUID> serviceCodes = new HashMap<>();
        jdbc.sql("select code, id from service where archived_at is null").query((rs, n) -> Map.entry(rs.getString(1), rs.getObject(2, UUID.class)))
                .list().forEach(e -> serviceCodes.put(e.getKey(), e.getValue()));
        Set<String> existing = new HashSet<>();
        List<String> ids = rows.stream().map(r -> Contact.blankToNull(r.get("student_id"))).filter(java.util.Objects::nonNull).distinct().toList();
        for (int i = 0; i < ids.size(); i += 1000) {
            existing.addAll(jdbc.sql("select student_id from student_profile where student_id in (:ids)")
                    .param("ids", ids.subList(i, Math.min(ids.size(), i + 1000))).query(String.class).list());
        }
        Set<String> seen = new HashSet<>();
        List<PlanRow> plan = new ArrayList<>();
        List<RowError> errors = new ArrayList<>();
        int errorRows = 0;
        for (int i = 0; i < rows.size(); i++) {
            int rowNo = i + 2; // header is row 1
            Map<String, String> r = rows.get(i);
            List<RowError> rowErrors = new ArrayList<>();
            String sid = Contact.blankToNull(r.get("student_id"));
            String name = Contact.blankToNull(r.get("full_name"));
            String email = Contact.blankToNull(r.get("email"));
            String mobile = Contact.blankToNull(r.get("mobile"));
            String status = Contact.blankToNull(r.get("status"));
            String servicesRaw = r.get("services");
            addIf(rowErrors, rowNo, "student_id", Contact.idProblem(sid));
            addIf(rowErrors, rowNo, "full_name", Contact.nameProblem(name));
            addIf(rowErrors, rowNo, "email", Contact.emailProblem(email));
            addIf(rowErrors, rowNo, "mobile", Contact.mobileProblem(mobile));
            if (status != null && !status.equalsIgnoreCase("ACTIVE") && !status.equalsIgnoreCase("INACTIVE")) {
                rowErrors.add(new RowError(rowNo, "status", "Use ACTIVE or INACTIVE"));
            }
            if (sid != null && !seen.add(sid.toLowerCase(Locale.ROOT))) {
                rowErrors.add(new RowError(rowNo, "student_id", "Duplicate student ID in this file"));
            }
            List<String> services = null;
            if (servicesRaw != null && !servicesRaw.isBlank()) {
                services = Arrays.stream(servicesRaw.split("\\|")).map(s -> s.trim().toUpperCase(Locale.ROOT)).filter(s -> !s.isEmpty()).distinct().toList();
                for (String code : services) {
                    if (!serviceCodes.containsKey(code)) rowErrors.add(new RowError(rowNo, "services", "Unknown service code " + code));
                }
            }
            String action = rowErrors.isEmpty() ? (existing.contains(sid) ? "UPDATE" : "INSERT") : "ERROR";
            if (!rowErrors.isEmpty()) {
                errorRows++;
                for (RowError e : rowErrors) if (errors.size() < MAX_ERRORS) errors.add(e);
            }
            plan.add(new PlanRow(rowNo, action, sid, name, email, mobile, status == null ? null : status.toUpperCase(Locale.ROOT), services));
        }
        Counts counts = new Counts(rows.size(), (int) plan.stream().filter(p -> p.action().equals("INSERT")).count(),
                (int) plan.stream().filter(p -> p.action().equals("UPDATE")).count(), errorRows);
        UUID jobId = UUID.randomUUID();
        jdbc.sql("""
                insert into import_job (id, actor_id, state, file_hash, file_name, created_at, counts, row_errors, plan)
                values (?, ?, 'PREVIEWED', ?, ?, ?, cast(? as jsonb), cast(? as jsonb), cast(? as jsonb))
                """)
                .params(jobId, actorId, Tokens.sha256(bytes), filename == null ? null : filename.substring(0, Math.min(255, filename.length())),
                        Timestamp.from(clock.instant()), json.write(counts), json.write(errors),
                        json.write(Map.of("rows", plan.stream().filter(p -> !p.action().equals("ERROR")).toList())))
                .update();
        audit.record(actorId, "IMPORT_PREVIEWED", "IMPORT_JOB", jobId, Map.of("total", counts.total(), "insert", counts.insert(),
                "update", counts.update(), "error", counts.error()));
        return new Preview(jobId, "PREVIEWED", counts, errors, plan.stream().limit(50).toList());
    }

    private static void addIf(List<RowError> list, int row, String field, String problem) {
        if (problem != null) list.add(new RowError(row, field, problem));
    }

    // ---------------------------------------------------------------- commit

    @Transactional
    public CommitResult commit(UUID actorId, UUID jobId, boolean applyServices) {
        record Job(String state, String plan) {}
        Job job = jdbc.sql("select state, plan::text from import_job where id = ? for update").param(jobId)
                .query((rs, n) -> new Job(rs.getString(1), rs.getString(2))).optional()
                .orElseThrow(() -> ApiException.notFound("Import job"));
        if (!"PREVIEWED".equals(job.state())) {
            throw ApiException.conflict("IMPORT_ALREADY_COMMITTED", "This import was already committed");
        }
        List<PlanRow> rows = new ArrayList<>();
        for (JsonNode n : json.tree(job.plan()).get("rows")) {
            rows.add(json.mapper().treeToValue(n, PlanRow.class));
        }
        Map<String, UUID> serviceCodes = new HashMap<>();
        jdbc.sql("select code, id from service where archived_at is null").query((rs, n) -> Map.entry(rs.getString(1), rs.getObject(2, UUID.class)))
                .list().forEach(e -> serviceCodes.put(e.getKey(), e.getValue()));
        int inserted = 0;
        int updated = 0;
        int assignments = 0;
        List<String> created = new ArrayList<>();
        // Revalidate against the current database; any drift aborts the whole import (all-or-nothing).
        for (PlanRow r : rows) {
            UUID accountId = jdbc.sql("select account_id from student_profile where student_id = ?").param(r.studentId())
                    .query(UUID.class).optional().orElse(null);
            if ("INSERT".equals(r.action()) && accountId != null) {
                throw ApiException.unprocessable("IMPORT_STALE", "Row " + r.row() + ": student " + r.studentId() + " now exists. Preview again.", null);
            }
            if ("UPDATE".equals(r.action()) && accountId == null) {
                throw ApiException.unprocessable("IMPORT_STALE", "Row " + r.row() + ": student " + r.studentId() + " no longer exists. Preview again.", null);
            }
            List<UUID> serviceIds = null;
            if (applyServices && r.services() != null) {
                serviceIds = new ArrayList<>();
                for (String code : r.services()) {
                    UUID id = serviceCodes.get(code);
                    if (id == null) throw ApiException.unprocessable("IMPORT_STALE", "Row " + r.row() + ": service " + code + " is no longer available", null);
                    serviceIds.add(id);
                }
            }
            AccountStatus status = r.status() == null ? AccountStatus.ACTIVE : AccountStatus.valueOf(r.status());
            if ("INSERT".equals(r.action())) {
                // Unusable random password: credentials are issued by the separate onboarding action.
                accountId = students.provision(r.studentId(), r.fullName(), r.email(), r.mobile(), status,
                        encoder.encode(Tokens.base64Url(Tokens.randomBytes(32))));
                created.add(accountId.toString());
                inserted++;
            } else {
                jdbc.sql("select id from account where id = ? for no key update").param(accountId).query(UUID.class).single();
                jdbc.sql("update student_profile set full_name = ?, email = ?, mobile = ? where account_id = ?")
                        .params(r.fullName(), r.email(), r.mobile(), accountId).update();
                if (r.status() != null) {
                    int changed = jdbc.sql("""
                            update account set status = ?, auth_version = auth_version + 1, updated_at = ?, version = version + 1
                            where id = ? and status <> ?
                            """).params(status.name(), Timestamp.from(clock.instant()), accountId, status.name()).update();
                    if (changed > 0 && status == AccountStatus.INACTIVE) refresh.revokeAll(accountId);
                }
                updated++;
            }
            if (serviceIds != null) {
                entitlements.replaceStudentServices(accountId, serviceIds);
                assignments++;
            }
        }
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("inserted", inserted);
        counts.put("updated", updated);
        counts.put("assignmentsChanged", assignments);
        jdbc.sql("""
                update import_job set state = 'COMMITTED', completed_at = ?, counts = counts || cast(? as jsonb),
                  plan = plan || cast(? as jsonb) where id = ?
                """)
                .params(Timestamp.from(clock.instant()), json.write(counts), json.write(Map.of("createdAccounts", created)), jobId)
                .update();
        audit.record(actorId, "IMPORT_COMMITTED", "IMPORT_JOB", jobId, counts);
        return new CommitResult(jobId, inserted, updated, assignments);
    }

    /**
     * One-time onboarding: temporary passwords for students created by this import, returned once as CSV.
     * Passwords are never stored in the job, the audit log or application logs.
     */
    @Transactional
    public byte[] issueCredentials(UUID actorId, UUID jobId) throws IOException {
        record Job(String state, String plan) {}
        Job job = jdbc.sql("select state, plan::text from import_job where id = ? for update").param(jobId)
                .query((rs, n) -> new Job(rs.getString(1), rs.getString(2))).optional()
                .orElseThrow(() -> ApiException.notFound("Import job"));
        if (!"COMMITTED".equals(job.state())) {
            throw ApiException.conflict("CREDENTIALS_UNAVAILABLE", "Credentials can be issued once, after the import is committed");
        }
        List<List<String>> table = new ArrayList<>();
        JsonNode createdNode = json.tree(job.plan()).get("createdAccounts");
        if (createdNode != null) {
            for (JsonNode n : createdNode) {
                UUID id = UUID.fromString(n.asString());
                jdbc.sql("select id from account where id = ? for no key update").param(id).query(UUID.class).single();
                Account a = accounts.findById(id).orElse(null);
                if (a == null || !a.isMustChangePassword()) continue; // already onboarded: never overwrite
                String sid = jdbc.sql("select student_id from student_profile where account_id = ?").param(id).query(String.class).single();
                String temp = Tokens.temporaryPassword();
                a.changePassword(encoder.encode(temp), true, clock.instant());
                accounts.save(a);
                refresh.revokeAll(id);
                table.add(List.of(sid, a.getLoginId(), temp));
            }
        }
        accounts.flush();
        jdbc.sql("update import_job set state = 'CREDENTIALS_ISSUED' where id = ?").param(jobId).update();
        audit.record(actorId, "IMPORT_CREDENTIALS_ISSUED", "IMPORT_JOB", jobId, Map.of("accounts", table.size()));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Spreadsheet.csv(out, List.of("student_id", "login_id", "temporary_password"), table);
        return out.toByteArray();
    }
}
