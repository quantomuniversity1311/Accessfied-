package in.edu.quantumuniversity.access.auth;

import in.edu.quantumuniversity.access.common.error.ErrorResponse;
import in.edu.quantumuniversity.access.common.json.Json;
import in.edu.quantumuniversity.access.common.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.stereotype.Component;

/** 401/403 responses in the standard error envelope; security failures are logged without secrets. */
@Component
public class JsonSecurityHandlers {
    private static final Logger security = LoggerFactory.getLogger("SECURITY");
    private final Json json;

    public JsonSecurityHandlers(Json json) {
        this.json = json;
    }

    public AuthenticationEntryPoint entryPoint() {
        return (req, res, ex) -> {
            security.info("401 {} {}", req.getMethod(), req.getRequestURI());
            write(res, 401, "UNAUTHENTICATED", "Please log in again");
        };
    }

    public AccessDeniedHandler deniedHandler() {
        return (req, res, ex) -> {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (ex instanceof CsrfException) {
                security.info("403 CSRF {} {}", req.getMethod(), req.getRequestURI());
                write(res, 403, "CSRF_INVALID", "Your session check failed. Reload the page and try again.");
                return;
            }
            boolean pwd = auth != null && auth.getAuthorities().stream()
                    .anyMatch(a -> PrincipalConverter.PASSWORD_CHANGE_REQUIRED.equals(a.getAuthority()));
            security.info("403 {} {} principal={}", req.getMethod(), req.getRequestURI(), auth == null ? "-" : auth.getName());
            if (pwd) {
                write(res, 403, "PASSWORD_CHANGE_REQUIRED", "Set a new password to continue");
            } else {
                write(res, 403, "FORBIDDEN", "You do not have access to this resource");
            }
        };
    }

    private void write(HttpServletResponse res, int status, String code, String message) throws IOException {
        res.setStatus(status);
        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
        res.setHeader("Cache-Control", "no-store");
        res.getWriter().write(json.write(new ErrorResponse(code, message, CorrelationIdFilter.current(), null)));
    }

    static boolean isMutating(HttpServletRequest req) {
        String m = req.getMethod();
        return !("GET".equals(m) || "HEAD".equals(m) || "OPTIONS".equals(m) || "TRACE".equals(m));
    }
}
