package in.edu.quantumuniversity.access.auth;

import java.util.Collection;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;

public class QaAuthentication extends AbstractAuthenticationToken {
    private final AccountPrincipal principal;
    private final String token;

    public QaAuthentication(AccountPrincipal principal, String token, Collection<? extends GrantedAuthority> authorities) {
        super(authorities);
        this.principal = principal;
        this.token = token;
        setAuthenticated(true);
    }

    @Override
    public Object getCredentials() {
        return token;
    }

    @Override
    public AccountPrincipal getPrincipal() {
        return principal;
    }

    @Override
    public String getName() {
        return principal.accountId().toString();
    }
}
