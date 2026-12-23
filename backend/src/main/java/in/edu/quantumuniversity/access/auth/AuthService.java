package in.edu.quantumuniversity.access.auth;

import in.edu.quantumuniversity.access.audit.AuditService;
import in.edu.quantumuniversity.access.common.config.QaProperties;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.ratelimit.RateLimiter;
import java.time.Clock;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class AuthService {
    private static final Logger security = LoggerFactory.getLogger("SECURITY");
    private static final String GENERIC = "That ID and password don't match.";

    private final AccountRepository accounts;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final RefreshTokenService refresh;
    private final RateLimiter limiter;
    private final QaProperties props;
    private final AuditService audit;
    private final JdbcClient jdbc;
    private final Clock clock;
    private final String dummyHash;
    private final PasswordHashing hashing;
    private final TransactionTemplate tx;

    public AuthService(AccountRepository accounts, PasswordEncoder encoder, JwtService jwt, RefreshTokenService refresh,
                       RateLimiter limiter, QaProperties props, AuditService audit, JdbcClient jdbc, Clock clock,
                       PasswordHashing hashing, PlatformTransactionManager tm) {
        this.accounts = accounts;
        this.encoder = encoder;
        this.jwt = jwt;
        this.refresh = refresh;
        this.limiter = limiter;
        this.props = props;
        this.audit = audit;
        this.jdbc = jdbc;
        this.clock = clock;
        this.dummyHash = encoder.encode("timing-equalizer-" + UUID.randomUUID());
        this.hashing = hashing;
        this.tx = new TransactionTemplate(tm);
    }

    public record Session(Account account, JwtService.Issued access, RefreshTokenService.Issued refresh) {}

    /**
     * Password checks run outside any transaction: Argon2id takes a while, and holding a pooled
     * connection meanwhile would let a burst of logins starve scans of connections.
     */
    public Session login(String rawLoginId, String password, String clientIp) {
        String loginId = Account.normalizeLogin(rawLoginId);
        QaProperties.RateLimit rl = props.rateLimit();
        if (!limiter.tryAcquire("login:ip:" + clientIp, rl.loginPerIp(), rl.loginWindow())
                || !limiter.tryAcquire("login:acct:" + loginId, rl.loginPerAccount(), rl.loginWindow())) {
            security.info("login throttled ip={}", clientIp);
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "Too many attempts. Wait a few minutes and try again.");
        }
        Optional<Account> found = loginId == null || loginId.isEmpty() ? Optional.empty() : accounts.findByLoginId(loginId);
        boolean ok = found.isPresent() && hashing.matches(password, found.get().getPasswordHash());
        if (found.isEmpty()) {
            hashing.matches(password, dummyHash);
        }
        if (!ok || !found.get().isActive()) {
            security.info("login failed ip={}", clientIp);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", GENERIC);
        }
        UUID id = found.get().getId();
        String verifiedHash = found.get().getPasswordHash();
        Session session = tx.execute(status -> {
            // Recheck inside the transaction: the account may have been deactivated or its password
            // changed while the hash was being checked.
            Account account = accounts.findById(id)
                    .filter(Account::isActive)
                    .filter(a -> a.getPasswordHash().equals(verifiedHash))
                    .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", GENERIC));
            return new Session(account, jwt.issue(account), refresh.issue(account.getId(), UUID.randomUUID()));
        });
        limiter.reset("login:acct:" + loginId);
        return session;
    }

    /** Commits even when refusing, so a reuse-triggered family revocation is not rolled back. */
    @Transactional(noRollbackFor = in.edu.quantumuniversity.access.common.error.ApiException.class)
    public Session refresh(String token) {
        RefreshTokenService.Rotation rot = refresh.rotate(token)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Please log in again"));
        Account account = accounts.findById(rot.accountId()).filter(Account::isActive).orElse(null);
        if (account == null) {
            refresh.revokeAll(rot.accountId());
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Please log in again");
        }
        return new Session(account, jwt.issue(account), rot.next());
    }

    @Transactional
    public void logout(String refreshToken) {
        if (refreshToken != null) {
            refresh.revokeFamilyOf(refreshToken);
        }
    }

    /**
     * Changes the caller's password, invalidates all other sessions and returns a fresh session.
     * Hashing happens before the transaction; the write rechecks that the password didn't change meanwhile.
     */
    public Session changePassword(AccountPrincipal principal, String current, String next) {
        Account before = accounts.findById(principal.accountId())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Please log in again"));
        String verifiedHash = before.getPasswordHash();
        if (current == null || !hashing.matches(current, verifiedHash)) {
            throw ApiException.validation("Invalid input", Map.of("currentPassword", "That isn't your current password"));
        }
        PasswordPolicy.check(next, before.getLoginId(), "newPassword");
        if (hashing.matches(next, verifiedHash)) {
            throw ApiException.validation("Invalid input", Map.of("newPassword", "Choose a password you haven't just used"));
        }
        String newHash = hashing.encode(next);
        return tx.execute(status -> {
            jdbc.sql("select id from account where id = ? for no key update").param(before.getId()).query(UUID.class).optional();
            Account account = accounts.findById(before.getId())
                    .filter(a -> a.getPasswordHash().equals(verifiedHash))
                    .orElseThrow(() -> ApiException.validation("Invalid input", Map.of("currentPassword", "That isn't your current password")));
            account.changePassword(newHash, false, clock.instant());
            accounts.saveAndFlush(account);
            refresh.revokeAll(account.getId());
            security.info("password changed account={}", account.getId());
            return new Session(account, jwt.issue(account), refresh.issue(account.getId(), UUID.randomUUID()));
        });
    }

    /**
     * Admin reset: issues a temporary password returned once to the admin, forces a change on next
     * login and revokes every session. Only the event is audited, never the password.
     */
    public String resetPassword(UUID actorId, UUID accountId, Role expectedRole) {
        String temp = in.edu.quantumuniversity.access.common.crypto.Tokens.temporaryPassword();
        String hash = hashing.encode(temp);
        tx.executeWithoutResult(status -> storeReset(actorId, accountId, expectedRole, hash));
        return temp;
    }

    private void storeReset(UUID actorId, UUID accountId, Role expectedRole, String hash) {
        jdbc.sql("select id from account where id = ? for no key update").param(accountId).query(UUID.class).optional()
                .orElseThrow(() -> ApiException.notFound("Account"));
        Account account = accounts.findById(accountId).filter(a -> a.getRole() == expectedRole)
                .orElseThrow(() -> ApiException.notFound("Account"));
        account.changePassword(hash, true, clock.instant());
        accounts.saveAndFlush(account);
        refresh.revokeAll(accountId);
        audit.record(actorId, "PASSWORD_RESET", expectedRole.name(), accountId, null);
    }

    public MeView me(AccountPrincipal principal) {
        Account a = accounts.findById(principal.accountId())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Please log in again"));
        MeView.Profile profile = switch (a.getRole()) {
            case STUDENT -> jdbc.sql("select student_id, full_name, email, mobile, photo_key is not null from student_profile where account_id = ?")
                    .param(a.getId())
                    .query((rs, n) -> new MeView.Profile(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getBoolean(5)))
                    .optional().orElse(null);
            case STAFF -> jdbc.sql("select staff_id, full_name, email, mobile from staff_profile where account_id = ?")
                    .param(a.getId())
                    .query((rs, n) -> new MeView.Profile(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), null))
                    .optional().orElse(null);
            case ADMIN -> new MeView.Profile(a.getLoginId(), "Administrator", null, null, null);
        };
        return new MeView(a.getId(), a.getRole().name(), a.getLoginId(), a.getStatus().name(), a.isMustChangePassword(),
                profile, clock.instant());
    }
}
