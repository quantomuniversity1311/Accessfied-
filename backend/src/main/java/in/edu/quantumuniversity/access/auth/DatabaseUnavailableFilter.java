package in.edu.quantumuniversity.access.auth;

import in.edu.quantumuniversity.access.common.web.CorrelationIdFilter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * The per-request account check (PrincipalConverter) reads the database inside the security filter
 * chain, where the controller advice can't map errors. When the database is unreachable or the pool
 * is exhausted, answer 503 UNAVAILABLE like every other endpoint, never 500 and never 401 (which
 * would log the user out). Clients show "unknown" and retry.
 */
public class DatabaseUnavailableFilter extends OncePerRequestFilter {
    private static final Logger log = LoggerFactory.getLogger(DatabaseUnavailableFilter.class);

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        try {
            chain.doFilter(req, res);
        } catch (RuntimeException e) {
            if (!isUnavailable(e) || res.isCommitted()) {
                throw e;
            }
            log.error("Database unavailable during authentication: {}", rootName(e));
            res.resetBuffer();
            res.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
            res.setContentType("application/json");
            res.setHeader("Cache-Control", "no-store");
            res.getWriter().write("{\"code\":\"UNAVAILABLE\",\"message\":\"The service is temporarily unavailable\",\"correlationId\":\""
                    + CorrelationIdFilter.current() + "\"}");
        }
    }

    private static boolean isUnavailable(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof DataAccessResourceFailureException || t instanceof TransientDataAccessException
                    || t instanceof CannotCreateTransactionException) {
                return true;
            }
        }
        return false;
    }

    private static String rootName(Throwable e) {
        return e.getClass().getSimpleName();
    }
}
