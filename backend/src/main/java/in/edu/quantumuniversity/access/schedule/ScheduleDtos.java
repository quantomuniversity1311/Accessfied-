package in.edu.quantumuniversity.access.schedule;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class ScheduleDtos {
    private ScheduleDtos() {}

    /** Times are campus-local "HH:mm". endNextDay is derived when omitted (end <= start means next day). */
    public record RuleInput(@NotNull @Size(min = 1, max = 80) String name, int weekday,
                            @NotNull String start, @NotNull String end, Boolean endNextDay, Integer sessionLimit) {}

    public record PolicyRequest(@NotNull LocalDate effectiveDate, @NotNull PolicyMode mode, Integer dailyLimit,
                                @NotNull @Size(max = ScheduleValidator.MAX_RULES) List<@Valid RuleInput> rules) {}

    public record RuleView(String name, int weekday, String start, String end, boolean endNextDay, Integer sessionLimit) {}

    public record RevisionView(UUID id, UUID serviceId, int revisionNo, LocalDate effectiveDate, PolicyMode mode,
                               Integer dailyLimit, String status, Instant createdAt, Instant publishedAt, long version,
                               List<RuleView> rules) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record DatedSession(LocalDate date, String name, Instant startsAt, Instant endsAt, PolicyMode mode,
                               Integer maxScans, Integer revisionNo, boolean materialized, UUID instanceId) {}

    public record PreviewResponse(LocalDate from, LocalDate to, List<DatedSession> sessions, List<String> conflicts) {}
}
