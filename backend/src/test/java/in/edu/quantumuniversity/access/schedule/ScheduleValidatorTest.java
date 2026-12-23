package in.edu.quantumuniversity.access.schedule;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ScheduleValidatorTest {
    static RuleSpec rule(String name, int wd, String s, String e, Integer limit) {
        LocalTime st = LocalTime.parse(s);
        LocalTime en = LocalTime.parse(e);
        return new RuleSpec(name, wd, st, en, !en.isAfter(st), limit);
    }

    @Test
    void acceptsTheIllustrativeMessSchedule() {
        List<RuleSpec> rules = List.of(rule("Breakfast", 1, "08:00", "09:30", 1), rule("Lunch", 1, "12:30", "14:30", 1),
                rule("Dinner", 1, "19:30", "21:30", 1));
        assertThat(ScheduleValidator.validate(PolicyMode.SESSION, null, rules)).isEmpty();
    }

    @Test
    void rejectsSameDayOverlap() {
        Map<String, String> issues = ScheduleValidator.validate(PolicyMode.SESSION, null,
                List.of(rule("A", 1, "08:00", "10:00", 1), rule("B", 1, "09:59", "11:00", 1)));
        assertThat(issues).containsKey("rules");
    }

    @Test
    void adjacentSessionsDoNotOverlap() {
        assertThat(ScheduleValidator.validate(PolicyMode.SESSION, null,
                List.of(rule("A", 1, "08:00", "10:00", 1), rule("B", 1, "10:00", "11:00", 1)))).isEmpty();
    }

    @Test
    void rejectsOvernightCarryOverIntoNextDay() {
        Map<String, String> issues = ScheduleValidator.validate(PolicyMode.UNLIMITED, null,
                List.of(rule("Late", 1, "22:00", "02:00", null), rule("Early", 2, "01:00", "03:00", null)));
        assertThat(issues.get("rules")).contains("overlaps");
    }

    @Test
    void sundayOvernightWrapsIntoMonday() {
        Map<String, String> issues = ScheduleValidator.validate(PolicyMode.UNLIMITED, null,
                List.of(rule("Sunday late", 7, "23:00", "01:00", null), rule("Monday early", 1, "00:30", "02:00", null)));
        assertThat(issues).containsKey("rules");
    }

    @Test
    void fullDayIsMidnightToNextMidnight() {
        RuleSpec fullDay = rule("All day", 3, "00:00", "00:00", null);
        assertThat(fullDay.endNextDay()).isTrue();
        assertThat(fullDay.durationMinutes()).isEqualTo(1440);
        assertThat(ScheduleValidator.validate(PolicyMode.UNLIMITED, null, List.of(fullDay))).isEmpty();
    }

    @Test
    void modeAndLimitCombinations() {
        assertThat(ScheduleValidator.validate(PolicyMode.SESSION, null, List.of(rule("A", 1, "08:00", "09:00", null)))).isNotEmpty();
        assertThat(ScheduleValidator.validate(PolicyMode.SESSION, null, List.of(rule("A", 1, "08:00", "09:00", 0)))).isNotEmpty();
        assertThat(ScheduleValidator.validate(PolicyMode.DAILY, null, List.of(rule("A", 1, "08:00", "09:00", null)))).containsKey("dailyLimit");
        assertThat(ScheduleValidator.validate(PolicyMode.DAILY, 2, List.of(rule("A", 1, "08:00", "09:00", 1)))).isNotEmpty();
        assertThat(ScheduleValidator.validate(PolicyMode.UNLIMITED, 3, List.of(rule("A", 1, "08:00", "09:00", null)))).containsKey("dailyLimit");
        assertThat(ScheduleValidator.validate(PolicyMode.DAILY, 2, List.of(rule("A", 1, "08:00", "09:00", null)))).isEmpty();
    }

    @Test
    void rejectsEmptyAndDuplicateNames() {
        assertThat(ScheduleValidator.validate(PolicyMode.UNLIMITED, null, List.of())).containsKey("rules");
        assertThat(ScheduleValidator.validate(PolicyMode.UNLIMITED, null,
                List.of(rule("A", 1, "08:00", "09:00", null), rule("a", 1, "10:00", "11:00", null)))).isNotEmpty();
    }

    @Test
    void boundaryBetweenRevisionsDetectsCarriedOvernightSession() {
        LocalDate boundary = LocalDate.of(2027, 3, 2); // Tuesday; the day before is Monday
        List<RuleSpec> before = List.of(rule("Night", 1, "22:00", "02:00", null));
        List<RuleSpec> after = List.of(rule("Early", 2, "01:00", "03:00", null));
        assertThat(ScheduleValidator.boundaryOverlap(before, after, boundary)).isNotNull();
        assertThat(ScheduleValidator.boundaryOverlap(before, List.of(rule("Morning", 2, "02:00", "04:00", null)), boundary)).isNull();
    }
}
