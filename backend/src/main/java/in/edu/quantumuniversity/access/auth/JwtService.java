package in.edu.quantumuniversity.access.auth;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import in.edu.quantumuniversity.access.common.config.QaProperties;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

/** Short-lived HS256 access tokens carrying issuer, audience, subject, role and auth_version. */
@Service
public class JwtService {
    public static final String CLAIM_ROLE = "role";
    public static final String CLAIM_AUTH_VERSION = "av";

    private final NimbusJwtEncoder encoder;
    private final NimbusJwtDecoder decoder;
    private final QaProperties.Jwt cfg;
    private final Clock clock;

    public JwtService(QaProperties props, Clock clock) {
        this.cfg = props.jwt();
        this.clock = clock;
        byte[] secret = cfg.secret() == null ? new byte[0] : cfg.secret().getBytes(StandardCharsets.UTF_8);
        if (secret.length < 32) {
            throw new IllegalStateException("qa.jwt.secret must be at least 32 bytes");
        }
        SecretKey key = new SecretKeySpec(secret, "HmacSHA256");
        this.encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        this.decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        JwtTimestampValidator ts = new JwtTimestampValidator(java.time.Duration.ofSeconds(5));
        ts.setClock(clock);
        OAuth2TokenValidator<Jwt> validator = new DelegatingOAuth2TokenValidator<>(
                ts,
                new JwtIssuerValidator(cfg.issuer()),
                new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains(cfg.audience())));
        this.decoder.setJwtValidator(validator);
    }

    public record Issued(String token, Instant expiresAt) {}

    public Issued issue(Account account) {
        Instant now = clock.instant();
        Instant exp = now.plus(cfg.accessTtl());
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(cfg.issuer())
                .audience(List.of(cfg.audience()))
                .subject(account.getId().toString())
                .issuedAt(now)
                .expiresAt(exp)
                .claim(CLAIM_ROLE, account.getRole().name())
                .claim(CLAIM_AUTH_VERSION, account.getAuthVersion())
                .build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return new Issued(token, exp);
    }

    public JwtDecoder decoder() {
        return decoder;
    }
}
