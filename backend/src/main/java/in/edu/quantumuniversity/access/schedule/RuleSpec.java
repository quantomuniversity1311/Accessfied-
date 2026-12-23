package in.edu.quantumuniversity.access.schedule;

import in.edu.quantumuniversity.access.common.time.Campus;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

/** A recurring weekly session rule. weekday: ISO 1 = Monday ... 7 = Sunday (campus calendar). */
public record RuleSpec(String name, int weekday, LocalTime start, LocalTime end, boolean endNextDay, Integer sessionLimit) {
    public static final int WEEK_MINUTES = 7 * 1440;

    public int startMinute() {
        return start.getHour() * 60 + start.getMinute();
    }

    public int durationMinutes() {
        int s = startMinute();
        int e = end.getHour() * 60 + end.getMinute();
        return endNextDay ? 1440 - s + e : e - s;
    }

    /** Minutes from Monday 00:00 of the campus week. */
    public int weekStart() {
        return (weekday - 1) * 1440 + startMinute();
    }

    public Instant startsOn(LocalDate date) {
        return Campus.at(date, start);
    }

    public Instant endsOn(LocalDate date) {
        return Campus.at(endNextDay ? date.plusDays(1) : date, end);
    }
}
