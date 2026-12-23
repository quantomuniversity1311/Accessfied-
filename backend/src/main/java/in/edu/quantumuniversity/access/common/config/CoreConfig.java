package in.edu.quantumuniversity.access.common.config;

import java.time.Clock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class CoreConfig {

    /** Authoritative server clock (UTC). Tests replace it with a controllable clock. */
    @Bean
    @ConditionalOnMissingBean
    public Clock clock() {
        return Clock.systemUTC();
    }

    /** Argon2id; parameters are calibrated per deployment (defaults follow the OWASP minimum). */
    @Bean
    public PasswordEncoder passwordEncoder(QaProperties props) {
        QaProperties.Argon2 a = props.argon2();
        return new Argon2PasswordEncoder(a.saltLength(), a.hashLength(), a.parallelism(), a.memoryKib(), a.iterations());
    }
}
