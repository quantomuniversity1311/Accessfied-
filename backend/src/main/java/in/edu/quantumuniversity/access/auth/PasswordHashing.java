package in.edu.quantumuniversity.access.auth;

import in.edu.quantumuniversity.access.common.error.ApiException;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Runs Argon2id work with bounded concurrency. Each hash uses about 19 MiB and a full CPU for a
 * while, so a burst of logins (everyone opening the app at once) must queue here rather than
 * exhaust memory or take every CPU from scanning. Callers never hold a database connection while
 * hashing, so a burst can't starve scans of connections either.
 */
@Component
public class PasswordHashing {
    private static final long WAIT_SECONDS = 10;

    private final PasswordEncoder encoder;
    private final Semaphore permits;

    public PasswordHashing(PasswordEncoder encoder) {
        this.encoder = encoder;
        // Half the CPUs at most: during a login rush the other half stays free for scans, which matter
        // more at a service counter. Extra logins wait (fairly) up to WAIT_SECONDS.
        this.permits = new Semaphore(Math.max(1, Runtime.getRuntime().availableProcessors() / 2), true);
    }

    public boolean matches(String raw, String hash) {
        return run(() -> encoder.matches(raw == null ? "" : raw, hash));
    }

    public String encode(String raw) {
        return run(() -> encoder.encode(raw));
    }

    private <T> T run(Supplier<T> work) {
        boolean acquired;
        try {
            acquired = permits.tryAcquire(WAIT_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            acquired = false;
        }
        if (!acquired) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "UNAVAILABLE", "Sign-in is busy right now. Try again in a moment.");
        }
        try {
            return work.get();
        } finally {
            permits.release();
        }
    }
}
