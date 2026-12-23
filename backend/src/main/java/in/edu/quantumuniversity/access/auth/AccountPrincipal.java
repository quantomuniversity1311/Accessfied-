package in.edu.quantumuniversity.access.auth;

import java.util.UUID;

/** The authenticated caller, rebuilt from the database on every request. */
public record AccountPrincipal(UUID accountId, Role role, String loginId, int authVersion, boolean mustChangePassword) {
    public boolean is(Role r) {
        return role == r;
    }
}
