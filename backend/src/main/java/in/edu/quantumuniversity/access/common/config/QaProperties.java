package in.edu.quantumuniversity.access.common.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** All tunables in one place. Values come from application.yml / environment variables. */
@ConfigurationProperties(prefix = "qa")
public record QaProperties(
        Jwt jwt,
        Cookies cookies,
        Qr qr,
        Duration refreshTtl,
        Argon2 argon2,
        RateLimit rateLimit,
        Photos photos,
        Bootstrap bootstrap,
        Import importLimits,
        Reports reports,
        int materializeDays) {

    public record Jwt(String secret, String issuer, String audience, Duration accessTtl) {}

    public record Cookies(boolean secure) {}

    public record Qr(String secret, Duration ttl, Duration cleanupGrace) {}

    public record Argon2(int saltLength, int hashLength, int parallelism, int memoryKib, int iterations) {}

    public record RateLimit(int loginPerAccount, int loginPerIp, Duration loginWindow, int qrPerStudent, Duration qrWindow) {}

    public record Photos(String dir, long maxBytes) {}

    public record Bootstrap(String adminLogin, String adminPassword) {}

    public record Import(long maxBytes, int maxRows) {}

    public record Reports(int maxRangeDays, int maxExportRows) {}
}
