package in.edu.quantumuniversity.access.auth;

import static org.assertj.core.api.Assertions.assertThat;

import in.edu.quantumuniversity.access.common.ratelimit.RateLimiter;
import in.edu.quantumuniversity.access.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class RateLimiterTest {
    @Test
    void slidingWindow() {
        MutableClock clock = new MutableClock(Instant.parse("2027-03-01T00:00:00Z"));
        RateLimiter limiter = new RateLimiter(clock);
        for (int i = 0; i < 5; i++) assertThat(limiter.tryAcquire("k", 5, Duration.ofMinutes(1))).isTrue();
        assertThat(limiter.tryAcquire("k", 5, Duration.ofMinutes(1))).isFalse();
        assertThat(limiter.tryAcquire("other", 5, Duration.ofMinutes(1))).isTrue();
        clock.advance(Duration.ofSeconds(61));
        assertThat(limiter.tryAcquire("k", 5, Duration.ofMinutes(1))).isTrue();
    }
}
