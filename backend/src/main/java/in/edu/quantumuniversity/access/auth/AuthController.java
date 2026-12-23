package in.edu.quantumuniversity.access.auth;

import com.fasterxml.jackson.annotation.JsonInclude;
import in.edu.quantumuniversity.access.common.config.QaProperties;
import in.edu.quantumuniversity.access.common.web.ClientIp;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Authentication")
public class AuthController {
    private final AuthService auth;
    private final AuthCookies cookies;
    private final QaProperties props;

    public AuthController(AuthService auth, AuthCookies cookies, QaProperties props) {
        this.auth = auth;
        this.cookies = cookies;
        this.props = props;
    }

    public record LoginRequest(@NotBlank @Size(max = 64) String loginId, @NotBlank @Size(max = 128) String password) {}

    public record RefreshRequest(@Size(max = 64) String refreshToken) {}

    public record ChangePasswordRequest(@NotBlank @Size(max = 128) String currentPassword, @NotBlank @Size(max = 128) String newPassword) {}

    /** Native clients receive tokens in the body; browsers receive HttpOnly cookies only. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SessionResponse(MeView account, String accessToken, Instant accessTokenExpiresAt,
                                  String refreshToken, Instant refreshTokenExpiresAt) {}

    public record CsrfResponse(String headerName, String token) {}

    @GetMapping("/auth/csrf")
    @Operation(summary = "Issue the CSRF cookie and token for browser clients")
    public ResponseEntity<CsrfResponse> csrf(@io.swagger.v3.oas.annotations.Parameter(hidden = true) CsrfToken token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new CsrfResponse(token.getHeaderName(), token.getToken()));
    }

    @PostMapping("/auth/login")
    @Operation(summary = "Log in with login ID and password; the server decides the role")
    public ResponseEntity<SessionResponse> login(@Valid @RequestBody LoginRequest body, HttpServletRequest req, HttpServletResponse res) {
        AuthService.Session s = auth.login(body.loginId(), body.password(), ClientIp.of(req));
        return respond(s, req, res);
    }

    @PostMapping("/auth/refresh")
    @Operation(summary = "Rotate the refresh credential and issue a new access token")
    public ResponseEntity<SessionResponse> refresh(@RequestBody(required = false) RefreshRequest body, HttpServletRequest req, HttpServletResponse res) {
        String token = AuthCookies.isNative(req)
                ? (body == null ? null : body.refreshToken())
                : AuthCookies.read(req, AuthCookies.REFRESH);
        try {
            return respond(auth.refresh(token), req, res);
        } catch (RuntimeException e) {
            if (!AuthCookies.isNative(req)) {
                cookies.clear(res);
            }
            throw e;
        }
    }

    @PostMapping("/auth/logout")
    @Operation(summary = "Revoke the current refresh family and clear credentials")
    public ResponseEntity<Void> logout(@RequestBody(required = false) RefreshRequest body, HttpServletRequest req, HttpServletResponse res) {
        String token = AuthCookies.isNative(req)
                ? (body == null ? null : body.refreshToken())
                : AuthCookies.read(req, AuthCookies.REFRESH);
        auth.logout(token);
        if (!AuthCookies.isNative(req)) {
            cookies.clear(res);
        }
        return ResponseEntity.noContent().header("Clear-Site-Data", "\"cache\", \"storage\"").build();
    }

    @PostMapping("/auth/change-password")
    @Operation(summary = "Change password (also completes a forced first-login change); other sessions are revoked")
    public ResponseEntity<SessionResponse> changePassword(@AuthenticationPrincipal AccountPrincipal principal,
                                                          @Valid @RequestBody ChangePasswordRequest body,
                                                          HttpServletRequest req, HttpServletResponse res) {
        return respond(auth.changePassword(principal, body.currentPassword(), body.newPassword()), req, res);
    }

    @GetMapping("/me")
    @Operation(summary = "Minimal profile, role and account status of the caller")
    public ResponseEntity<MeView> me(@AuthenticationPrincipal AccountPrincipal principal) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.me(principal));
    }

    private ResponseEntity<SessionResponse> respond(AuthService.Session s, HttpServletRequest req, HttpServletResponse res) {
        MeView me = auth.me(new AccountPrincipal(s.account().getId(), s.account().getRole(), s.account().getLoginId(),
                s.account().getAuthVersion(), s.account().isMustChangePassword()));
        SessionResponse body;
        if (AuthCookies.isNative(req)) {
            body = new SessionResponse(me, s.access().token(), s.access().expiresAt(), s.refresh().token(), s.refresh().expiresAt());
        } else {
            cookies.write(res, s.access().token(), props.jwt().accessTtl(), s.refresh().token(), props.refreshTtl());
            body = new SessionResponse(me, null, s.access().expiresAt(), null, s.refresh().expiresAt());
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    static Map<String, String> none() {
        return Map.of();
    }
}
