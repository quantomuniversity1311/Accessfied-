package in.edu.quantumuniversity.access.scan;

import static in.edu.quantumuniversity.access.support.Http.json;
import static in.edu.quantumuniversity.access.support.Http.loginNative;
import static in.edu.quantumuniversity.access.support.Http.nativeClient;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import in.edu.quantumuniversity.access.support.Fixtures;
import in.edu.quantumuniversity.access.support.Fixtures.Person;
import in.edu.quantumuniversity.access.student.PhotoStorage;
import in.edu.quantumuniversity.access.support.IntegrationTest;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/** API contract of POST /api/v1/scans/verify (LLD p.16) and student/staff read models. */
class ScanApiIT extends IntegrationTest {
    @Autowired
    MockMvc mvc;

    @Autowired
    PhotoStorage photos;

    UUID mess;
    Person student;
    String staffToken;
    String studentToken;

    @BeforeEach
    void setUp() throws Exception {
        mess = fx.mess(BASE_DATE.minusDays(7));
        Person staff = fx.staff("QS-0001");
        student = fx.student("00012345", "Demo Student", "ACTIVE");
        fx.entitleStaff(staff, mess);
        fx.entitleStudent(student, mess);
        clock.set(at(BASE_DATE, "08:35")); // access tokens live 10 minutes on the server clock
        staffToken = loginNative(mvc, "QS-0001", Fixtures.PASSWORD);
        studentToken = loginNative(mvc, "00012345", Fixtures.PASSWORD);
    }

    private String qr() throws Exception {
        MvcResult r = mvc.perform(nativeClient(post("/api/v1/me/qr-token"), studentToken)).andExpect(status().isOk()).andReturn();
        assertThat((String) json(r, "$.expiresAt")).isEqualTo(clock.instant().plusSeconds(45).toString());
        assertThat((String) json(r, "$.serverTime")).isEqualTo(clock.instant().toString());
        return json(r, "$.token");
    }

    @Test
    @DisplayName("Granted result matches the documented contract; replay is labeled")
    void grantedContract() throws Exception {
        String key = UUID.randomUUID().toString();
        String body = "{\"serviceId\":\"" + mess + "\",\"qrToken\":\"" + qr() + "\"}";
        mvc.perform(nativeClient(post("/api/v1/scans/verify"), staffToken).header("Idempotency-Key", key)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scanId").isString())
                .andExpect(jsonPath("$.decision").value("GRANTED"))
                .andExpect(jsonPath("$.reasonCode").value("OK"))
                .andExpect(jsonPath("$.service").value("Mess"))
                .andExpect(jsonPath("$.session").value("Breakfast"))
                .andExpect(jsonPath("$.scannedAt").value(at(BASE_DATE, "08:35").toString()))
                .andExpect(jsonPath("$.student.id").value("00012345"))
                .andExpect(jsonPath("$.student.name").value("Demo Student"))
                .andExpect(jsonPath("$.usage.used").value(1))
                .andExpect(jsonPath("$.usage.max").value(1))
                .andExpect(jsonPath("$.usage.remaining").value(0))
                .andExpect(jsonPath("$.replayed").value(false));
        mvc.perform(nativeClient(post("/api/v1/scans/verify"), staffToken).header("Idempotency-Key", key)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.replayed").value(true));
    }

    @Test
    @DisplayName("Idempotency-Key is required and must be a UUID; mismatched reuse is 409")
    void idempotencyHeader() throws Exception {
        String body = "{\"serviceId\":\"" + mess + "\",\"qrToken\":\"" + qr() + "\"}";
        mvc.perform(nativeClient(post("/api/v1/scans/verify"), staffToken).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(nativeClient(post("/api/v1/scans/verify"), staffToken).header("Idempotency-Key", "abc")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest());
        String key = UUID.randomUUID().toString();
        mvc.perform(nativeClient(post("/api/v1/scans/verify"), staffToken).header("Idempotency-Key", key)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
        mvc.perform(nativeClient(post("/api/v1/scans/verify"), staffToken).header("Idempotency-Key", key)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"serviceId\":\"" + mess + "\",\"qrToken\":\"" + fx.qr(fx.student("QU27-0778")) + "\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("IDEMPOTENCY_CONFLICT"));
    }

    @Test
    @DisplayName("Client-supplied identity, session or verification status in the body has no effect")
    void noAuthorityFromBody() throws Exception {
        Person victim = fx.student("QU27-0777");
        fx.entitleStudent(victim, mess);
        MvcResult r = mvc.perform(nativeClient(post("/api/v1/scans/verify"), staffToken).header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"serviceId\":\"" + mess + "\",\"qrToken\":\"" + qr() + "\",\"studentId\":\"QU27-0777\","
                                + "\"decision\":\"GRANTED\",\"session\":\"Lunch\",\"deviceTime\":\"2020-01-01T00:00:00Z\"}"))
                .andReturn();
        if (r.getResponse().getStatus() == 200) {
            assertThat((String) json(r, "$.student.id")).isEqualTo("00012345");
            assertThat((String) json(r, "$.session")).isEqualTo("Breakfast");
        } else {
            assertThat(r.getResponse().getStatus()).isEqualTo(400);
        }
        assertThat(fx.used(victim)).isZero();
    }

    @Test
    @DisplayName("Forbidden staff receive 403 with no student data")
    void forbiddenHasNoStudentData() throws Exception {
        fx.staff("QS-0002");
        String outsider = loginNative(mvc, "QS-0002", Fixtures.PASSWORD);
        MvcResult r = mvc.perform(nativeClient(post("/api/v1/scans/verify"), outsider).header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"serviceId\":\"" + mess + "\",\"qrToken\":\"" + qr() + "\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("STAFF_FORBIDDEN")).andReturn();
        assertThat(r.getResponse().getContentAsString()).doesNotContain("00012345").doesNotContain("Demo Student");
    }

    @Test
    @DisplayName("Student services show today's sessions with remaining usage; history is own-only")
    void studentReadModels() throws Exception {
        mvc.perform(nativeClient(post("/api/v1/scans/verify"), staffToken).header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).content("{\"serviceId\":\"" + mess + "\",\"qrToken\":\"" + qr() + "\"}"))
                .andExpect(status().isOk());
        mvc.perform(nativeClient(get("/api/v1/me/services"), studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.services[0].code").value("MESS"))
                .andExpect(jsonPath("$.services[0].availability").value("ACTIVE"))
                .andExpect(jsonPath("$.services[0].current.name").value("Breakfast"))
                .andExpect(jsonPath("$.services[0].current.state").value("USED"))
                .andExpect(jsonPath("$.services[0].current.remaining").value(0))
                .andExpect(jsonPath("$.services[0].next.name").value("Lunch"))
                .andExpect(jsonPath("$.services[0].today.length()").value(3));
        mvc.perform(nativeClient(get("/api/v1/me/scans"), studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].decision").value("GRANTED"))
                .andExpect(jsonPath("$.items[0].staffId").doesNotExist());
        mvc.perform(nativeClient(get("/api/v1/me/services"), staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.services[0].grantedToday").value(1))
                .andExpect(jsonPath("$.services[0].current.used").doesNotExist());
        mvc.perform(nativeClient(get("/api/v1/me/scans").param("q", "000123"), staffToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].studentId").value("00012345"));
    }

    private String scanId(String token, String qrToken) throws Exception {
        MvcResult r = mvc.perform(nativeClient(post("/api/v1/scans/verify"), token).header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"serviceId\":\"" + mess + "\",\"qrToken\":\"" + qrToken + "\"}"))
                .andExpect(status().isOk()).andReturn();
        return json(r, "$.scanId");
    }

    @Test
    @DisplayName("A student photo goes only to the staff member who scanned them, for a decision that reveals identity, for 10 minutes")
    void photoIsScoped() throws Exception {
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n', 0, 0, 0, 0};
        fx.jdbc().sql("update student_profile set photo_key = ? where account_id = ?").params(photos.store(png), student.id()).update();
        Person other = fx.staff("QS-0002");
        fx.entitleStaff(other, mess);
        String otherToken = loginNative(mvc, "QS-0002", Fixtures.PASSWORD);

        String granted = scanId(staffToken, qr());
        mvc.perform(nativeClient(get("/api/v1/scans/" + granted + "/student-photo"), staffToken))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "image/png"))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));
        // Another staff member, even one at the same service, gets nothing.
        mvc.perform(nativeClient(get("/api/v1/scans/" + granted + "/student-photo"), otherToken)).andExpect(status().isNotFound());
        // Students can't use the staff endpoint at all.
        mvc.perform(nativeClient(get("/api/v1/scans/" + granted + "/student-photo"), studentToken)).andExpect(status().isForbidden());

        // A revoked code does not reveal whose it was, so neither does the photo endpoint.
        String oldCode = qr();
        fx.jdbc().sql("update student_profile set qr_epoch = qr_epoch + 1 where account_id = ?").param(student.id()).update();
        String revoked = scanId(staffToken, oldCode);
        mvc.perform(nativeClient(get("/api/v1/scans/" + revoked + "/student-photo"), staffToken)).andExpect(status().isNotFound());

        // After the short window the photo is gone, even for the staff member who scanned.
        clock.advance(Duration.ofMinutes(10));
        String fresh = loginNative(mvc, "QS-0001", Fixtures.PASSWORD);
        mvc.perform(nativeClient(get("/api/v1/scans/" + granted + "/student-photo"), fresh)).andExpect(status().isNotFound());
    }
}
