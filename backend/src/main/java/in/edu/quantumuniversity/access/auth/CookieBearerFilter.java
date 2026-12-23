package in.edu.quantumuniversity.access.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Promotes the HttpOnly qa_access cookie to an Authorization header for browser requests. Registered
 * after CsrfFilter, so the CSRF decision is made while the request still looks cookie-authenticated.
 */
public class CookieBearerFilter extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        if (req.getHeader(HttpHeaders.AUTHORIZATION) != null || AuthCookies.isNative(req)
                || QaBearerTokenResolver.PUBLIC.contains(req.getRequestURI())) {
            chain.doFilter(req, res);
            return;
        }
        String cookie = AuthCookies.read(req, AuthCookies.ACCESS);
        if (cookie == null || cookie.isBlank()) {
            chain.doFilter(req, res);
            return;
        }
        String value = "Bearer " + cookie;
        chain.doFilter(new HttpServletRequestWrapper(req) {
            @Override
            public String getHeader(String name) {
                return HttpHeaders.AUTHORIZATION.equalsIgnoreCase(name) ? value : super.getHeader(name);
            }

            @Override
            public Enumeration<String> getHeaders(String name) {
                return HttpHeaders.AUTHORIZATION.equalsIgnoreCase(name) ? Collections.enumeration(List.of(value)) : super.getHeaders(name);
            }

            @Override
            public Enumeration<String> getHeaderNames() {
                List<String> names = Collections.list(super.getHeaderNames());
                names.add(HttpHeaders.AUTHORIZATION);
                return Collections.enumeration(names);
            }
        }, res);
    }
}
