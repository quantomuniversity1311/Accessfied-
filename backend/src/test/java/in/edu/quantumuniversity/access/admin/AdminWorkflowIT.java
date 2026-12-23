package in.edu.quantumuniversity.access.admin;

import static in.edu.quantumuniversity.access.support.Http.json;
import static in.edu.quantumuniversity.access.support.Http.loginNative;
import static in.edu.quantumuniversity.access.support.Http.nativeClient;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import in.edu.quantumuniversity.access.scan.VerificationService;
import in.edu.quantumuniversity.access.support.Fixtures;
import in.edu.quantumuniversity.access.support.Fixtures.Person;
import in.edu.quantumuniversity.access.support.IntegrationTest;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/** Admin workflows: T09 schedules, T10 import/reports/audit, credentials and optimistic edits. */
class AdminWorkflowIT extends IntegrationTest {
    @Autowired
    MockMvc mvc;
    @Autowired
    VerificationService verification;

    String admin;

    @BeforeEach
    void setUp() throws Exception {
        fx.admin("admin");
        admin = loginNative(mvc, "admin", Fixtures.PASSWORD);
    }

    private MvcResult postJson(String url, String body) throws Exception {
        return mvc.perform(nativeClient(post(url), admin).contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
    }

    private static String policy(String date, String mode, String daily, String rules) {
        return "{\"effectiveDate\":\"" + date + "\",\"mode\":\"" + mode + "\",\"dailyLimit\":" + daily + ",\"rules\":[" + rules + "]}";
    }

    private static String rule(String name, int wd, String s, String e, String limit) {
        return "{\"name\":\"" + name + "\",\"weekday\":" + wd + ",\"start\":\"" + s + "\",\"end\":\"" + e + "\",\"sessionLimit\":" + limit + "}";
    }

    @Test
    @DisplayName("Services: create, validate code, optimistic edit with If-Match")
    void servicesCrud() throws Exception {
        MvcResult created = postJson("/api/v1/admin/services", "{\"code\":\"library\",\"name\":\"Library\"}");
        assertThat(created.getResponse().getStatus()).isEqualTo(201);
        String id = json(created, "$.id");
        assertThat((String) json(created, "$.code")).isEqualTo("LIBRARY");
        assertThat(postJson("/api/v1/admin/services", "{\"code\":\"LIBRARY\",\"name\":\"Dup\"}").getResponse().getStatus()).isEqualTo(400);
        mvc.perform(nativeClient(patch("/api/v1/admin/services/" + id), admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Library\",\"active\":false,\"archived\":false}")).andExpect(status().isPreconditionRequired());
        mvc.perform(nativeClient(patch("/api/v1/admin/services/" + id), admin).header("If-Match", "0").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Central library\",\"active\":false,\"archived\":false}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
        mvc.perform(nativeClient(patch("/api/v1/admin/services/" + id), admin).header("If-Match", "0").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Stale\",\"active\":true,\"archived\":false}")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EDIT_CONFLICT"));
    }

    @Test
    @DisplayName("T09 schedules: overlap and invalid limits rejected; past dates can't publish; future publish materializes")
    void scheduleLifecycle() throws Exception {
        String svc = json(postJson("/api/v1/admin/services", "{\"code\":\"MESS\",\"name\":\"Mess\"}"), "$.id");
        MvcResult overlap = postJson("/api/v1/admin/services/" + svc + "/policies", policy(BASE_DATE.plusDays(1).toString(), "SESSION", "null",
                rule("Breakfast", 2, "08:00", "09:30", "1") + "," + rule("Brunch", 2, "09:00", "10:00", "1")));
        assertThat(overlap.getResponse().getStatus()).isEqualTo(422);
        assertThat((String) json(overlap, "$.code")).isEqualTo("INVALID_SCHEDULE");
        assertThat(postJson("/api/v1/admin/services/" + svc + "/policies", policy(BASE_DATE.plusDays(1).toString(), "SESSION", "null",
                rule("Breakfast", 2, "08:00", "09:30", "0"))).getResponse().getStatus()).isEqualTo(422);

        StringBuilder week = new StringBuilder();
        for (int wd = 1; wd <= 7; wd++) {
            if (wd > 1) week.append(',');
            week.append(rule("Breakfast", wd, "08:00", "09:30", "1")).append(',').append(rule("Dinner", wd, "19:30", "21:30", "1"));
        }
        MvcResult past = postJson("/api/v1/admin/services/" + svc + "/policies", policy(BASE_DATE.toString(), "SESSION", "null", week.toString()));
        assertThat(past.getResponse().getStatus()).isEqualTo(201);
        String pastId = json(past, "$.id");
        mvc.perform(nativeClient(post("/api/v1/admin/policies/" + pastId + "/publish"), admin).header("If-Match", "0"))
                .andExpect(status().isUnprocessableEntity());

        MvcResult draft = postJson("/api/v1/admin/services/" + svc + "/policies", policy(BASE_DATE.plusDays(1).toString(), "SESSION", "null", week.toString()));
        String draftId = json(draft, "$.id");
        mvc.perform(nativeClient(get("/api/v1/admin/services/" + svc + "/sessions"), admin)
                        .param("from", BASE_DATE.plusDays(1).toString()).param("to", BASE_DATE.plusDays(2).toString()).param("draftId", draftId))
                .andExpect(status().isOk()).andExpect(jsonPath("$.sessions.length()").value(4)).andExpect(jsonPath("$.conflicts.length()").value(0));
        mvc.perform(nativeClient(post("/api/v1/admin/policies/" + draftId + "/publish"), admin).header("If-Match", "0"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PUBLISHED"));
        mvc.perform(nativeClient(get("/api/v1/admin/services/" + svc + "/sessions"), admin)
                        .param("from", BASE_DATE.plusDays(1).toString()).param("to", BASE_DATE.plusDays(1).toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions.length()").value(2))
                .andExpect(jsonPath("$.sessions[0].materialized").value(true))
                .andExpect(jsonPath("$.sessions[0].startsAt").value(at(BASE_DATE.plusDays(1), "08:00").toString()));
        mvc.perform(nativeClient(patch("/api/v1/admin/policies/" + draftId), admin).header("If-Match", "1").contentType(MediaType.APPLICATION_JSON)
                .content(policy(BASE_DATE.plusDays(2).toString(), "SESSION", "null", week.toString()))).andExpect(status().isConflict());
        assertThatThrownBy(() -> fx.jdbc().sql("update policy_revision set daily_limit = null where id = ?").param(UUID.fromString(draftId)).update())
                .hasMessageContaining("immutable");
        assertThat(fx.jdbc().sql("select count(*) from audit_event where action = 'POLICY_PUBLISHED'").query(Long.class).single()).isEqualTo(1);
    }

    @Test
    @DisplayName("Students: leading zeros preserved, one-time temporary password, revoke QR, reset password")
    void studentLifecycle() throws Exception {
        MvcResult created = postJson("/api/v1/admin/students", "{\"studentId\":\"000123\",\"fullName\":\"Zero Lead\",\"email\":\"z@example.edu\"}");
        assertThat(created.getResponse().getStatus()).isEqualTo(201);
        assertThat((String) json(created, "$.record.studentId")).isEqualTo("000123");
        String temp = json(created, "$.temporaryPassword");
        String id = json(created, "$.record.accountId");
        assertThat(postJson("/api/v1/admin/students", "{\"studentId\":\"000123\",\"fullName\":\"Dup\"}").getResponse().getStatus()).isEqualTo(400);
        assertThat(postJson("/api/v1/admin/students", "{\"studentId\":\"x\",\"fullName\":\"Bad\",\"email\":\"nope\"}").getResponse().getStatus()).isEqualTo(400);
        assertThat(fx.jdbc().sql("select count(*) from audit_event where safe_diff::text like ?").param("%" + temp + "%").query(Long.class).single()).isZero();

        String studentToken = loginNative(mvc, "000123", temp);
        mvc.perform(nativeClient(get("/api/v1/me"), studentToken)).andExpect(jsonPath("$.mustChangePassword").value(true));

        mvc.perform(nativeClient(get("/api/v1/admin/students"), admin).param("q", "0001")).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].studentId").value("000123"));

        // Reset QR: the old code stops verifying and the student gets a different permanent one.
        UUID mess = fx.mess(BASE_DATE.minusDays(7));
        Person staff = fx.staff("QS-0001");
        fx.entitleStaff(staff, mess);
        mvc.perform(nativeClient(put("/api/v1/admin/students/" + id + "/services/" + mess), admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"enabled\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.current").value(true));
        fx.jdbc().sql("update account set must_change_password = false where id = ?").param(UUID.fromString(id)).update();
        String token = fx.qr(new Person(UUID.fromString(id), "000123", in.edu.quantumuniversity.access.auth.Role.STUDENT, 0));
        mvc.perform(nativeClient(post("/api/v1/admin/students/" + id + "/revoke-qr"), admin)).andExpect(status().isNoContent());
        clock.set(at(BASE_DATE, "08:30"));
        admin = loginNative(mvc, "admin", Fixtures.PASSWORD); // access tokens are short-lived on the server clock
        assertThat(verification.verify(staff.principal(), UUID.randomUUID(), mess, token).reasonCode()).isEqualTo("QR_REVOKED");
        String replacement = fx.qr(new Person(UUID.fromString(id), "000123", in.edu.quantumuniversity.access.auth.Role.STUDENT, 0));
        assertThat(replacement).isNotEqualTo(token);
        assertThat(verification.verify(staff.principal(), UUID.randomUUID(), mess, replacement).decision()).isEqualTo("GRANTED");

        MvcResult reset = mvc.perform(nativeClient(post("/api/v1/admin/students/" + id + "/reset-password"), admin)).andExpect(status().isOk()).andReturn();
        String temp2 = json(reset, "$.temporaryPassword");
        assertThat(temp2).isNotEqualTo(temp);
        mvc.perform(nativeClient(post("/api/v1/auth/login"), null).contentType(MediaType.APPLICATION_JSON)
                .content("{\"loginId\":\"000123\",\"password\":\"" + temp + "\"}")).andExpect(status().isUnauthorized());
        loginNative(mvc, "000123", temp2);
        assertThat(fx.jdbc().sql("select count(*) from audit_event where action in ('STUDENT_CREATED','QR_REVOKED','PASSWORD_RESET','STUDENT_ENTITLEMENT_SET')")
                .query(Long.class).single()).isEqualTo(4);
    }

    @Test
    @DisplayName("T10 import: duplicates rejected, leading zeros preserved, commit is all-or-nothing, credentials issued once")
    void importWorkflow() throws Exception {
        fx.service("MESS");
        fx.service("TRANSPORT");
        fx.student("QU27-0500", "Existing Person", "ACTIVE");
        String csv = "student_id,full_name,email,mobile,status,services\n"
                + "000777,Leading Zero,lz@example.edu,,ACTIVE,MESS|TRANSPORT\n"
                + "QU27-0500,Existing Renamed,,,,MESS\n"
                + "000777,Duplicate Row,,,,\n"
                + "QU27-0600,Bad Service,,,,GYM\n"
                + "QU27-0601,\"=HYPERLINK(\"\"http://x\"\")\",,,INACTIVE,\n";
        MvcResult preview = mvc.perform(nativeClient(multipart("/api/v1/admin/students/import/preview"), admin)
                        .file(new MockMultipartFile("file", "students.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isOk()).andReturn();
        assertThat((Integer) json(preview, "$.counts.total")).isEqualTo(5);
        assertThat((Integer) json(preview, "$.counts.insert")).isEqualTo(2);
        assertThat((Integer) json(preview, "$.counts.update")).isEqualTo(1);
        assertThat((Integer) json(preview, "$.counts.error")).isEqualTo(2);
        String jobId = json(preview, "$.jobId");

        MvcResult commit = postJson("/api/v1/admin/students/import/" + jobId + "/commit", "{\"applyServices\":true}");
        assertThat(commit.getResponse().getStatus()).isEqualTo(200);
        assertThat((Integer) json(commit, "$.inserted")).isEqualTo(2);
        assertThat((Integer) json(commit, "$.updated")).isEqualTo(1);
        assertThat(fx.jdbc().sql("select full_name from student_profile where student_id = '000777'").query(String.class).single()).isEqualTo("Leading Zero");
        assertThat(fx.jdbc().sql("select count(*) from student_entitlement e join student_profile p on p.account_id = e.student_id where p.student_id = '000777' and e.enabled")
                .query(Long.class).single()).isEqualTo(2);
        MvcResult again = postJson("/api/v1/admin/students/import/" + jobId + "/commit", "{}");
        assertThat(again.getResponse().getStatus()).as(again.getResponse().getContentAsString()).isEqualTo(409);

        MvcResult creds = mvc.perform(nativeClient(post("/api/v1/admin/students/import/" + jobId + "/credentials"), admin))
                .andExpect(status().isOk()).andReturn();
        String credCsv = creds.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(credCsv).contains("000777").contains("qu27-0601");
        mvc.perform(nativeClient(post("/api/v1/admin/students/import/" + jobId + "/credentials"), admin)).andExpect(status().isConflict());
        String password = credCsv.lines().filter(l -> l.startsWith("000777")).findFirst().orElseThrow().split(",")[2];
        loginNative(mvc, "000777", password);
        assertThat(fx.jdbc().sql("select count(*) from import_job where plan::text like ? or row_errors::text like ?")
                .params("%" + password + "%", "%" + password + "%").query(Long.class).single()).isZero();

        // Stale preview: the same new ID created after preview aborts the whole commit.
        MvcResult p2 = mvc.perform(nativeClient(multipart("/api/v1/admin/students/import/preview"), admin)
                        .file(new MockMultipartFile("file", "s.csv", "text/csv", "student_id,full_name\nNEW-1,One\nNEW-2,Two\n".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isOk()).andReturn();
        fx.student("NEW-2");
        assertThat(postJson("/api/v1/admin/students/import/" + json(p2, "$.jobId") + "/commit", "{}").getResponse().getStatus()).isEqualTo(422);
        assertThat(fx.jdbc().sql("select count(*) from student_profile where student_id = 'NEW-1'").query(Long.class).single()).isZero();
    }

    @Test
    @DisplayName("T10 reports count committed attempts exactly; exports escape formulas; audit is append-only")
    void reportsAndAudit() throws Exception {
        UUID mess = fx.mess(BASE_DATE.minusDays(7));
        Person staff = fx.staff("QS-0001");
        Person a = fx.student("QU27-0001", "=cmd|' /C calc'!A0", "ACTIVE");
        Person b = fx.student("00042", "Second Student", "ACTIVE");
        fx.entitleStaff(staff, mess);
        fx.entitleStudent(a, mess);
        fx.entitleStudent(b, mess);
        clock.set(at(BASE_DATE, "08:10"));
        UUID key = UUID.randomUUID();
        String token = fx.qr(a);
        verification.verify(staff.principal(), key, mess, token);
        verification.verify(staff.principal(), key, mess, token); // replay: must not double count
        verification.verify(staff.principal(), UUID.randomUUID(), mess, fx.qr(a)); // denied
        verification.verify(staff.principal(), UUID.randomUUID(), mess, fx.qr(b)); // granted
        verification.verify(staff.principal(), UUID.randomUUID(), mess, "junk"); // denied invalid
        admin = loginNative(mvc, "admin", Fixtures.PASSWORD);

        mvc.perform(nativeClient(get("/api/v1/admin/reports/summary"), admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.granted").value(2))
                .andExpect(jsonPath("$.denied").value(2))
                .andExpect(jsonPath("$.activeStudents").value(2))
                .andExpect(jsonPath("$.activeServices").value(1))
                .andExpect(jsonPath("$.byService[0].granted").value(2))
                .andExpect(jsonPath("$.bySession[0].granted").value(2))
                .andExpect(jsonPath("$.byReason.length()").value(2))
                .andExpect(jsonPath("$.recent.length()").value(4));
        mvc.perform(nativeClient(get("/api/v1/admin/reports/scans"), admin).param("studentId", "00042"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
        MvcResult page1 = mvc.perform(nativeClient(get("/api/v1/admin/reports/scans"), admin).param("limit", "3")).andReturn();
        String cursor = json(page1, "$.nextCursor");
        mvc.perform(nativeClient(get("/api/v1/admin/reports/scans"), admin).param("limit", "3").param("cursor", cursor))
                .andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.nextCursor").doesNotExist());

        MvcResult csv = mvc.perform(nativeClient(get("/api/v1/admin/reports/scans/export"), admin).param("format", "csv"))
                .andExpect(status().isOk()).andReturn();
        String text = csv.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(text).contains("'=cmd").contains("00042").doesNotContain(",=cmd");
        MvcResult xlsx = mvc.perform(nativeClient(get("/api/v1/admin/reports/scans/export"), admin).param("format", "xlsx"))
                .andExpect(status().isOk()).andReturn();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsx.getResponse().getContentAsByteArray()))) {
            assertThat(wb.getSheetAt(0).getPhysicalNumberOfRows()).isEqualTo(5);
            boolean found = false;
            for (var row : wb.getSheetAt(0)) {
                var cell = row.getCell(5);
                if (cell != null && "00042".equals(cell.getStringCellValue())) found = true;
            }
            assertThat(found).as("leading-zero IDs exported as text").isTrue();
        }
        assertThat(fx.jdbc().sql("select count(*) from audit_event where action = 'REPORT_EXPORTED'").query(Long.class).single()).isEqualTo(2);
        mvc.perform(nativeClient(get("/api/v1/admin/audit-events"), admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].action").value("REPORT_EXPORTED"));
        assertThatThrownBy(() -> fx.jdbc().sql("update audit_event set action = 'X'").update()).hasMessageContaining("append-only");
        assertThatThrownBy(() -> fx.jdbc().sql("delete from scan_attempt").update()).hasMessageContaining("append-only");
    }

    @Test
    @DisplayName("Bulk assignment validates IDs and reports per-item results")
    void bulkAssignment() throws Exception {
        String svc = json(postJson("/api/v1/admin/services", "{\"code\":\"MESS\",\"name\":\"Mess\"}"), "$.id");
        fx.student("A-1");
        fx.student("A-2");
        MvcResult r = postJson("/api/v1/admin/services/" + svc + "/student-assignments/bulk",
                "{\"requestId\":\"" + UUID.randomUUID() + "\",\"action\":\"ASSIGN\",\"studentIds\":[\"A-1\",\"A-2\",\"missing\"]}");
        assertThat((Integer) json(r, "$.applied")).isEqualTo(2);
        assertThat((String) json(r, "$.results[2].result")).isEqualTo("NOT_FOUND");
        MvcResult rm = postJson("/api/v1/admin/services/" + svc + "/student-assignments/bulk",
                "{\"requestId\":\"" + UUID.randomUUID() + "\",\"action\":\"REMOVE\",\"studentIds\":[\"A-1\"]}");
        assertThat((String) json(rm, "$.results[0].result")).isEqualTo("REMOVED");
    }
}
