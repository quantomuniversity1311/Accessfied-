package in.edu.quantumuniversity.access.auth;

import in.edu.quantumuniversity.access.common.config.QaProperties;
import java.time.Clock;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Explicit admin bootstrap (LLD p.4): when QA_BOOTSTRAP_ADMIN_LOGIN and QA_BOOTSTRAP_ADMIN_PASSWORD
 * are set and no admin exists, one admin is created with a forced password change. Remove the
 * variables after first start. There is no public self-registration.
 */
@Component
@Order(10)
public class BootstrapAdmin implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(BootstrapAdmin.class);
    private final AccountRepository accounts;
    private final PasswordEncoder encoder;
    private final QaProperties props;
    private final Clock clock;

    public BootstrapAdmin(AccountRepository accounts, PasswordEncoder encoder, QaProperties props, Clock clock) {
        this.accounts = accounts;
        this.encoder = encoder;
        this.props = props;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        QaProperties.Bootstrap b = props.bootstrap();
        if (b == null || isBlank(b.adminLogin()) || isBlank(b.adminPassword())) {
            return;
        }
        if (accounts.existsByRole(Role.ADMIN)) {
            log.info("Bootstrap skipped: an admin account already exists");
            return;
        }
        PasswordPolicy.check(b.adminPassword(), b.adminLogin(), "adminPassword");
        accounts.save(new Account(UUID.randomUUID(), b.adminLogin(), Role.ADMIN, encoder.encode(b.adminPassword()),
                AccountStatus.ACTIVE, true, clock.instant()));
        log.info("Bootstrap admin created; a password change is required at first login");
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
