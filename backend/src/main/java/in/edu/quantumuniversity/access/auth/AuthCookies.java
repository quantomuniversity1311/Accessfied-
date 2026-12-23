package in.edu.quantumuniversity.access.auth;

import in.edu.quantumuniversity.access.common.config.QaProperties;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/** Browser credentials: Secure, HttpOnly, SameSite=Strict cookies scoped to the API paths. */
@Component
public class AuthCookies {
    public static final String ACCESS = "qa_access";
    public static final String REFRESH = "qa_refresh";
    public static final String NATIVE_HEADER = "X-QA-Client";

    private final boolean secure;

    public AuthCookies(QaProperties props) {
        this.secure = props.cookies().secure();
    }

    public static boolean isNative(HttpServletRequest req) {
        return "native".equalsIgnoreCase(req.getHeader(NATIVE_HEADER));
    }

    public static String read(HttpServletRequest req, String name) {
        Cookie[] cookies = req.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie c : cookies) {
            if (name.equals(c.getName())) {
                return c.getValue();
            }
        }
        return null;
    }

    public void write(HttpServletResponse res, String access, Duration accessTtl, String refresh, Duration refreshTtl) {
        res.addHeader(HttpHeaders.SET_COOKIE, cookie(ACCESS, access, "/api", accessTtl).toString());
        res.addHeader(HttpHeaders.SET_COOKIE, cookie(REFRESH, refresh, "/api/v1/auth", refreshTtl).toString());
    }

    public void clear(HttpServletResponse res) {
        res.addHeader(HttpHeaders.SET_COOKIE, cookie(ACCESS, "", "/api", Duration.ZERO).toString());
        res.addHeader(HttpHeaders.SET_COOKIE, cookie(REFRESH, "", "/api/v1/auth", Duration.ZERO).toString());
    }

    private ResponseCookie cookie(String name, String value, String path, Duration maxAge) {
        return ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Strict")
                .path(path)
                .maxAge(maxAge)
                .build();
    }
}
