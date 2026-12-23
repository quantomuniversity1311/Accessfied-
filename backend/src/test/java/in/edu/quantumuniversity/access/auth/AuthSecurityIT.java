package in.edu.quantumuniversity.access.auth;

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
import in.edu.quantumuniversity.access.support.IntegrationTest;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

class AuthSecurityIT extends IntegrationTest {
    @Autowired
    MockMvc mvc;

    private static String body(String login, String pw) {
        return "{\"loginId\":\"" + login + "\",\"password\":\"" + pw + "\"}";
    }

    @Test
    @DisplayName("Native login returns tokens; the role comes from the server, never from the request")
    void nativeLogin() throws Exception {
        fx.student("QU27-0001");
        mvc.perform(nativeClient(post("/api/v1/auth/login"), null).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"loginId\":\"  qu27-0001 \",\"password\":\"" + Fixtures.PASSWORD + "\",\"role\":\"ADMIN\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
                .andExpect(jsonPath("$.account.role").value("STUDENT"))
                .andExpect(jsonPath("$.account.profile.id").value("QU27-0001"))
                .andExpect(jsonPath("$.accessToken").isString())
                .andExpect(jsonPath("$.refreshToken").isString());
    }

    @Test
    @DisplayName("Browser login uses Secure HttpOnly SameSite cookies, returns no tokens, and requires CSRF")
    void browserLoginCookiesAndCsrf() throws Exception {
        fx.staff("QS-0001");
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(body("QS-0001", Fixtures.PASSWORD)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CSRF_INVALID"));

        MvcResult csrf = mvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn();
        String token = json(csrf, "$.token");
        Cookie xsrf = csrf.getResponse().getCookie("XSRF-TOKEN");
        assertThat(xsrf).isNotNull();

        MvcResult login = mvc.perform(post("/api/v1/auth/login").cookie(xsrf).header("X-XSRF-TOKEN", token)
                        .contentType(MediaType.APPLICATION_JSON).content(body("QS-0001", Fixtures.PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").doesNotExist())
                .andExpect(jsonPath("$.refreshToken").doesNotExist())
                .andReturn();
        List<String> setCookies = login.getResponse().getHeaders("Set-Cookie");
        String access = setCookies.stream().filter(c -> c.startsWith("qa_access=")).findFirst().orElseThrow();
        String refresh = setCookies.stream().filter(c -> c.startsWith("qa_refresh=")).findFirst().orElseThrow();
        for (String c : List.of(access, refresh)) {
            assertThat(c).contains("HttpOnly").contains("Secure").contains("SameSite=Strict");
        }
        assertThat(refresh).contains("Path=/api/v1/auth");
        Cookie accessCookie = login.getResponse().getCookie("qa_access");
        Cookie refreshCookie = login.getResponse().getCookie("qa_refresh");

        mvc.perform(get("/api/v1/me").cookie(accessCookie)).andExpect(status().isOk()).andExpect(jsonPath("$.role").value("STAFF"));
        mvc.perform(post("/api/v1/auth/logout").cookie(accessCookie, refreshCookie)).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/auth/logout").cookie(accessCookie, refreshCookie, xsrf).header("X-XSRF-TOKEN", token))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/v1/auth/refresh").cookie(refreshCookie, xsrf).header("X-XSRF-TOKEN", token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Invalid credentials and inactive accounts get the same generic 401")
    void genericFailures() throws Exception {
        fx.student("QU27-0001");
        fx.student("QU27-0002", "Inactive", "INACTIVE");
        for (String b : List.of(body("QU27-0001", "wrong-pass1"), body("nobody", "whatever12"), body("QU27-0002", Fixtures.PASSWORD))) {
            mvc.perform(nativeClient(post("/api/v1/auth/login"), null).contentType(MediaType.APPLICATION_JSON).content(b))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                    .andExpect(jsonPath("$.message").value("That ID and password don't match."))
                    .andExpect(jsonPath("$.correlationId").isString());
        }
    }

    @Test
    @DisplayName("Refresh rotates; reusing a rotated token revokes the whole family")
    void refreshRotationAndReuse() throws Exception {
        fx.student("QU27-0001");
        MvcResult login = mvc.perform(nativeClient(post("/api/v1/auth/login"), null).contentType(MediaType.APPLICATION_JSON)
                .content(body("QU27-0001", Fixtures.PASSWORD))).andReturn();
        String r1 = json(login, "$.refreshToken");
        MvcResult rot = mvc.perform(nativeClient(post("/api/v1/auth/refresh"), null).contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"" + r1 + "\"}")).andExpect(status().isOk()).andReturn();
        String r2 = json(rot, "$.refreshToken");
        assertThat(r2).isNotEqualTo(r1);
        mvc.perform(nativeClient(post("/api/v1/auth/refresh"), null).contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"" + r1 + "\"}")).andExpect(status().isUnauthorized());
        mvc.perform(nativeClient(post("/api/v1/auth/refresh"), null).contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"" + r2 + "\"}")).andExpect(status().isUnauthorized());
        assertThat(fx.jdbc().sql("select count(*) from refresh_session where revoked_at is null").query(Long.class).single()).isZero();
    }

    @Test
    @DisplayName("Forced password change: only /me, change-password and logout until changed; old tokens die")
    void forcedPasswordChange() throws Exception {
        Person s = fx.student("QU27-0001");
        fx.jdbc().sql("update account set must_change_password = true where id = ?").param(s.id()).update();
        String token = loginNative(mvc, "QU27-0001", Fixtures.PASSWORD);
        mvc.perform(nativeClient(get("/api/v1/me"), token)).andExpect(status().isOk()).andExpect(jsonPath("$.mustChangePassword").value(true));
        mvc.perform(nativeClient(get("/api/v1/me/services"), token)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PASSWORD_CHANGE_REQUIRED"));
        mvc.perform(nativeClient(post("/api/v1/me/qr-token"), token)).andExpect(status().isForbidden());
        mvc.perform(nativeClient(post("/api/v1/auth/change-password"), token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + Fixtures.PASSWORD + "\",\"newPassword\":\"short\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.newPassword").exists());
        MvcResult changed = mvc.perform(nativeClient(post("/api/v1/auth/change-password"), token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + Fixtures.PASSWORD + "\",\"newPassword\":\"brand-new-pass9\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.account.mustChangePassword").value(false)).andReturn();
        String fresh = json(changed, "$.accessToken");
        mvc.perform(nativeClient(get("/api/v1/me"), token)).andExpect(status().isUnauthorized());
        mvc.perform(nativeClient(get("/api/v1/me/services"), fresh)).andExpect(status().isOk());
        mvc.perform(nativeClient(post("/api/v1/me/qr-token"), fresh)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
                .andExpect(jsonPath("$.token").value(org.hamcrest.Matchers.startsWith("QA1:")))
                .andExpect(jsonPath("$.ttlSeconds").value(45));
    }

    @Test
    @DisplayName("Role and resource scope are enforced server-side on every request (T12)")
    void roleMatrix() throws Exception {
        fx.student("QU27-0001");
        fx.staff("QS-0001");
        fx.admin("admin");
        String student = loginNative(mvc, "QU27-0001", Fixtures.PASSWORD);
        String staff = loginNative(mvc, "QS-0001", Fixtures.PASSWORD);
        String admin = loginNative(mvc, "admin", Fixtures.PASSWORD);

        mvc.perform(get("/api/v1/me")).andExpect(status().isUnauthorized());
        mvc.perform(nativeClient(get("/api/v1/me"), "garbage")).andExpect(status().isUnauthorized());
        mvc.perform(nativeClient(post("/api/v1/scans/verify"), student).header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).content("{\"serviceId\":\"" + UUID.randomUUID() + "\",\"qrToken\":\"x\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(nativeClient(get("/api/v1/admin/students"), student)).andExpect(status().isForbidden());
        mvc.perform(nativeClient(get("/api/v1/admin/students"), staff)).andExpect(status().isForbidden());
        mvc.perform(nativeClient(get("/api/v1/admin/audit-events"), staff)).andExpect(status().isForbidden());
        mvc.perform(nativeClient(post("/api/v1/me/qr-token"), staff)).andExpect(status().isForbidden());
        mvc.perform(nativeClient(post("/api/v1/me/qr-token"), admin)).andExpect(status().isForbidden());
        mvc.perform(nativeClient(get("/api/v1/admin/students"), admin)).andExpect(status().isOk());
        mvc.perform(nativeClient(get("/api/v1/me/scans"), admin)).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Deactivation invalidates access tokens immediately")
    void deactivationKillsSessions() throws Exception {
        Person s = fx.student("QU27-0001");
        String token = loginNative(mvc, "QU27-0001", Fixtures.PASSWORD);
        mvc.perform(nativeClient(get("/api/v1/me"), token)).andExpect(status().isOk());
        fx.jdbc().sql("update account set status = 'INACTIVE', auth_version = auth_version + 1 where id = ?").param(s.id()).update();
        mvc.perform(nativeClient(get("/api/v1/me"), token)).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Object-level access: a student can't read sessions of a service they're not assigned to")
    void noIdor() throws Exception {
        Person s = fx.student("QU27-0001");
        UUID mess = fx.mess(BASE_DATE.minusDays(7));
        UUID other = fx.service("PARKING");
        fx.entitleStudent(s, mess);
        String token = loginNative(mvc, "QU27-0001", Fixtures.PASSWORD);
        mvc.perform(nativeClient(get("/api/v1/me/services/" + mess + "/sessions"), token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions.length()").value(3));
        mvc.perform(nativeClient(get("/api/v1/me/services/" + other + "/sessions"), token)).andExpect(status().isNotFound());
        mvc.perform(nativeClient(get("/api/v1/me/services"), token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.services.length()").value(1))
                .andExpect(jsonPath("$.timezone").value("Asia/Kolkata"));
    }
}
