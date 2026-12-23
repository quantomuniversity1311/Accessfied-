package in.edu.quantumuniversity.access.auth;

import java.util.List;
import java.util.UUID;
import org.springframework.core.convert.converter.Converter;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.stereotype.Component;

/**
 * Rechecks the account on every protected request (LLD p.11): the account must still exist, be ACTIVE,
 * hold the same role and the same auth_version as the token. A pending forced password change grants
 * only the PASSWORD_CHANGE_REQUIRED authority, which opens /me, change-password and logout.
 */
@Component
public class PrincipalConverter implements Converter<Jwt, AbstractAuthenticationToken> {
    public static final String PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";

    private final JdbcClient jdbc;

    public PrincipalConverter(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private record Row(String loginId, String role, String status, int authVersion, boolean mustChange) {}

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        UUID id;
        try {
            id = UUID.fromString(jwt.getSubject());
        } catch (RuntimeException e) {
            throw new InvalidBearerTokenException("Invalid token");
        }
        Row row = jdbc.sql("select login_id, role, status, auth_version, must_change_password from account where id = ?")
                .param(id)
                .query((rs, n) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3), rs.getInt(4), rs.getBoolean(5)))
                .optional()
                .orElseThrow(() -> new InvalidBearerTokenException("Invalid token"));
        Object av = jwt.getClaim(JwtService.CLAIM_AUTH_VERSION);
        Object role = jwt.getClaim(JwtService.CLAIM_ROLE);
        if (!"ACTIVE".equals(row.status())
                || !(av instanceof Number n && n.intValue() == row.authVersion())
                || !row.role().equals(role)) {
            throw new InvalidBearerTokenException("Session is no longer valid");
        }
        AccountPrincipal principal = new AccountPrincipal(id, Role.valueOf(row.role()), row.loginId(), row.authVersion(), row.mustChange());
        List<GrantedAuthority> authorities = row.mustChange()
                ? List.of(new SimpleGrantedAuthority(PASSWORD_CHANGE_REQUIRED))
                : List.of(new SimpleGrantedAuthority("ROLE_" + row.role()));
        return new QaAuthentication(principal, jwt.getTokenValue(), authorities);
    }
}
