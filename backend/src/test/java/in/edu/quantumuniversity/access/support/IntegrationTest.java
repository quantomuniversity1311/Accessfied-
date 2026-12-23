package in.edu.quantumuniversity.access.support;

import in.edu.quantumuniversity.access.common.time.Campus;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Real PostgreSQL via Testcontainers + Flyway (LLD p.19). One container for the whole suite; each test
 * starts from an empty schema. Test dates are in the future relative to the real date because the
 * database's immutability triggers use the database clock.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(IntegrationTest.ClockConfig.class)
public abstract class IntegrationTest {
    /** Monday. */
    public static final LocalDate BASE_DATE = LocalDate.of(2027, 3, 1);

    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18");

    static {
        POSTGRES.start();
    }

    @TestConfiguration
    static class ClockConfig {
        @Bean
        @Primary
        MutableClock testClock() {
            return new MutableClock(Campus.at(BASE_DATE, LocalTime.of(7, 0)));
        }
    }

    @Autowired
    protected MutableClock clock;
    @Autowired
    protected Fixtures fx;

    @BeforeEach
    void resetDatabase() {
        clock.set(at(BASE_DATE, "07:00"));
        fx.truncateAll();
    }

    /** Campus-local date/time to an instant. */
    public static Instant at(LocalDate date, String hhmm) {
        return Campus.at(date, LocalTime.parse(hhmm));
    }

    protected Clock clock() {
        return clock;
    }
}
