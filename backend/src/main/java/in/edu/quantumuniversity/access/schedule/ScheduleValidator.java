package in.edu.quantumuniversity.access.schedule;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Pure validation of policy revisions (no I/O, unit-tested). Messages are admin-facing. */
public final class ScheduleValidator {
    public static final int MAX_RULES = 70;
    private static final String[] DAYS = {"", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"};

    private ScheduleValidator() {}

    public static String day(int weekday) {
        return DAYS[weekday];
    }

    /** Mode/limit combinations, names, durations and weekly overlaps (including midnight carry-over). */
    public static Map<String, String> validate(PolicyMode mode, Integer dailyLimit, List<RuleSpec> rules) {
        Map<String, String> issues = new LinkedHashMap<>();
        if (mode == null) {
            issues.put("mode", "Choose SESSION, DAILY or UNLIMITED");
            return issues;
        }
        if (mode == PolicyMode.DAILY && (dailyLimit == null || dailyLimit < 1)) {
            issues.put("dailyLimit", "Daily limit must be a positive number");
        }
        if (mode != PolicyMode.DAILY && dailyLimit != null) {
            issues.put("dailyLimit", "Only DAILY policies have a daily limit");
        }
        if (dailyLimit != null && dailyLimit > 1000) {
            issues.put("dailyLimit", "Daily limit must be at most 1000");
        }
        if (rules == null || rules.isEmpty()) {
            issues.put("rules", "Add at least one session");
            return issues;
        }
        if (rules.size() > MAX_RULES) {
            issues.put("rules", "At most " + MAX_RULES + " sessions per revision");
            return issues;
        }
        Set<String> names = new HashSet<>();
        for (int i = 0; i < rules.size(); i++) {
            RuleSpec r = rules.get(i);
            String k = "rules[" + i + "]";
            if (r.name() == null || r.name().isBlank() || r.name().length() > 80) {
                issues.put(k + ".name", "Name is required (at most 80 characters)");
            }
            if (r.weekday() < 1 || r.weekday() > 7) {
                issues.put(k + ".weekday", "Weekday must be 1 (Monday) to 7 (Sunday)");
                continue;
            }
            if (r.start() == null || r.end() == null) {
                issues.put(k + ".start", "Start and end times are required");
                continue;
            }
            if (r.start().getSecond() != 0 || r.end().getSecond() != 0 || r.start().getNano() != 0 || r.end().getNano() != 0) {
                issues.put(k + ".start", "Use whole minutes");
            }
            int d = r.durationMinutes();
            if (d <= 0 || d > 1440 || (!r.endNextDay() && !r.end().isAfter(r.start())) || (r.endNextDay() && r.end().isAfter(r.start()))) {
                issues.put(k + ".end", "The session must end after it starts and last at most 24 hours");
            }
            switch (mode) {
                case SESSION -> {
                    if (r.sessionLimit() == null || r.sessionLimit() < 1 || r.sessionLimit() > 1000) {
                        issues.put(k + ".sessionLimit", "Each session needs a maximum of 1 to 1000 scans");
                    }
                }
                case DAILY, UNLIMITED -> {
                    if (r.sessionLimit() != null) {
                        issues.put(k + ".sessionLimit", "Per-session limits apply only to SESSION policies");
                    }
                }
            }
            if (r.name() != null && !names.add(r.weekday() + "|" + r.name().trim().toLowerCase())) {
                issues.put(k + ".name", "Session names must be unique per day");
            }
        }
        if (issues.isEmpty()) {
            String overlap = weeklyOverlap(rules);
            if (overlap != null) {
                issues.put("rules", overlap);
            }
        }
        return issues;
    }

    /** Pairwise overlap on the cyclic week, so Sunday-overnight sessions wrap into Monday. */
    static String weeklyOverlap(List<RuleSpec> rules) {
        int w = RuleSpec.WEEK_MINUTES;
        for (int i = 0; i < rules.size(); i++) {
            RuleSpec a = rules.get(i);
            int as = a.weekStart();
            int ae = as + a.durationMinutes();
            for (int j = i + 1; j < rules.size(); j++) {
                RuleSpec b = rules.get(j);
                int bs = b.weekStart();
                int be = bs + b.durationMinutes();
                for (int shift : new int[] {-w, 0, w}) {
                    if (as < be + shift && bs + shift < ae) {
                        return "'" + a.name() + "' (" + day(a.weekday()) + ") overlaps '" + b.name() + "' (" + day(b.weekday()) + ")";
                    }
                }
            }
        }
        return null;
    }

    /**
     * Revision boundary: sessions of {@code before} on {@code boundary - 1} that run past midnight must not
     * overlap sessions of {@code after} on {@code boundary}.
     */
    public static String boundaryOverlap(List<RuleSpec> before, List<RuleSpec> after, LocalDate boundary) {
        LocalDate prevDay = boundary.minusDays(1);
        int prevWd = prevDay.getDayOfWeek().getValue();
        int wd = boundary.getDayOfWeek().getValue();
        List<Instant[]> carried = new ArrayList<>();
        for (RuleSpec r : before) {
            if (r.weekday() == prevWd && r.endNextDay()) {
                carried.add(new Instant[] {r.startsOn(prevDay), r.endsOn(prevDay)});
            }
        }
        for (RuleSpec r : after) {
            if (r.weekday() != wd) continue;
            Instant s = r.startsOn(boundary);
            Instant e = r.endsOn(boundary);
            for (Instant[] c : carried) {
                if (s.isBefore(c[1]) && c[0].isBefore(e)) {
                    return "'" + r.name() + "' on " + boundary + " overlaps a session from " + prevDay + " that runs past midnight";
                }
            }
        }
        return null;
    }
}
