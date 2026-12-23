package in.edu.quantumuniversity.access.auth;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Set;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;

/**
 * Resolves the Authorization header only. Public auth endpoints never resolve a token, so a stale
 * credential cannot block login or refresh.
 *
 * <p>Browser cookies are deliberately NOT resolved here: Spring Security exempts from CSRF any request
 * whose bearer token this resolver finds. Cookie credentials are instead promoted to a header by
 * {@link CookieBearerFilter}, which runs after the CSRF filter, so cookie requests always get CSRF checks.
 */
public class QaBearerTokenResolver implements BearerTokenResolver {
    static final Set<String> PUBLIC = Set.of("/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/csrf");
    private final DefaultBearerTokenResolver header = new DefaultBearerTokenResolver();

    @Override
    public String resolve(HttpServletRequest request) {
        if (PUBLIC.contains(request.getRequestURI())) {
            return null;
        }
        return header.resolve(request);
    }
}
