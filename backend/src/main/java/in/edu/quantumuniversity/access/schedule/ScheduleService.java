package in.edu.quantumuniversity.access.schedule;

import in.edu.quantumuniversity.access.audit.AuditService;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.time.Campus;
import in.edu.quantumuniversity.access.common.web.IfMatch;
import java.sql.Date;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Draft -> publish -> materialize (LLD p.10). Published revisions are immutable. */
@Service
public class ScheduleService {
    private static final int MAX_PREVIEW_DAYS = 62;

    private final PolicyRevisionRepository revisions;
    private final SessionRuleRepository rules;
    private final Materializer materializer;
    private final SessionResolver resolver;
    private final AuditService audit;
    private final JdbcClient jdbc;
    private final Clock clock;

    public ScheduleService(PolicyRevisionRepository revisions, SessionRuleRepository rules, Materializer materializer,
                           SessionResolver resolver, AuditService audit, JdbcClient jdbc, Clock clock) {
        this.revisions = revisions;
        this.rules = rules;
        this.materializer = materializer;
        this.resolver = resolver;
        this.audit = audit;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ queries

    public List<ScheduleDtos.RevisionView> list(UUID serviceId) {
        requireService(serviceId);
        return revisions.findByServiceIdOrderByRevisionNoDesc(serviceId).stream().map(this::view).toList();
    }

    public ScheduleDtos.RevisionView get(UUID policyId) {
        return view(revisions.findById(policyId).orElseThrow(() -> ApiException.notFound("Policy revision")));
    }

    ScheduleDtos.RevisionView view(PolicyRevision r) {
        List<ScheduleDtos.RuleView> rv = rules.findByRevisionId(r.getId()).stream().map(SessionRule::spec)
                .sorted(Comparator.comparingInt(RuleSpec::weekday).thenComparing(RuleSpec::start))
                .map(s -> new ScheduleDtos.RuleView(s.name(), s.weekday(), s.start().toString(), s.end().toString(), s.endNextDay(), s.sessionLimit()))
                .toList();
        return new ScheduleDtos.RevisionView(r.getId(), r.getServiceId(), r.getRevisionNo(), r.getEffectiveDate(), r.getMode(),
                r.getDailyLimit(), r.getStatus(), r.getCreatedAt(), r.getPublishedAt(), r.getVersion(), rv);
    }

    List<RuleSpec> specs(UUID revisionId) {
        return rules.findByRevisionId(revisionId).stream().map(SessionRule::spec).toList();
    }

    // ------------------------------------------------------------------ drafts

    static List<RuleSpec> parse(List<ScheduleDtos.RuleInput> input, Map<String, String> issues) {
        List<RuleSpec> out = new ArrayList<>();
        for (int i = 0; i < input.size(); i++) {
            ScheduleDtos.RuleInput r = input.get(i);
            try {
                LocalTime s = LocalTime.parse(r.start());
                LocalTime e = LocalTime.parse(r.end());
                boolean next = r.endNextDay() != null ? r.endNextDay() : !e.isAfter(s);
                out.add(new RuleSpec(r.name() == null ? null : r.name().trim(), r.weekday(), s, e, next, r.sessionLimit()));
            } catch (DateTimeParseException | NullPointerException ex) {
                issues.put("rules[" + i + "].start", "Use HH:mm times");
            }
        }
        return out;
    }

    private List<RuleSpec> validated(ScheduleDtos.PolicyRequest req) {
        Map<String, String> issues = new LinkedHashMap<>();
        List<RuleSpec> specs = parse(req.rules(), issues);
        if (issues.isEmpty()) {
            issues.putAll(ScheduleValidator.validate(req.mode(), req.dailyLimit(), specs));
        }
        if (!issues.isEmpty()) {
            throw ApiException.unprocessable("INVALID_SCHEDULE", "The schedule has problems", issues);
        }
        return specs;
    }

    @Transactional
    public ScheduleDtos.RevisionView createDraft(UUID actorId, UUID serviceId, ScheduleDtos.PolicyRequest req) {
        lockService(serviceId);
        List<RuleSpec> specs = validated(req);
        PolicyRevision r = new PolicyRevision(UUID.randomUUID(), serviceId, revisions.maxRevisionNo(serviceId) + 1,
                req.effectiveDate(), req.mode(), req.dailyLimit(), actorId, clock.instant());
        revisions.saveAndFlush(r);
        specs.forEach(s -> rules.save(new SessionRule(UUID.randomUUID(), r.getId(), s)));
        rules.flush();
        audit.record(actorId, "POLICY_DRAFT_CREATED", "POLICY_REVISION", r.getId(),
                Map.of("serviceId", serviceId.toString(), "revisionNo", r.getRevisionNo(), "mode", req.mode().name()));
        return view(r);
    }

    @Transactional
    public ScheduleDtos.RevisionView updateDraft(UUID actorId, UUID policyId, String ifMatch, ScheduleDtos.PolicyRequest req) {
        PolicyRevision r = revisions.findById(policyId).orElseThrow(() -> ApiException.notFound("Policy revision"));
        lockService(r.getServiceId());
        IfMatch.check(ifMatch, r.getVersion());
        if (!r.isDraft()) {
            throw ApiException.conflict("POLICY_PUBLISHED", "Published revisions can't be changed. Create a new revision.");
        }
        List<RuleSpec> specs = validated(req);
        r.edit(req.effectiveDate(), req.mode(), req.dailyLimit());
        revisions.saveAndFlush(r);
        rules.deleteByRevisionId(r.getId());
        specs.forEach(s -> rules.save(new SessionRule(UUID.randomUUID(), r.getId(), s)));
        rules.flush();
        audit.record(actorId, "POLICY_DRAFT_UPDATED", "POLICY_REVISION", r.getId(), Map.of("revisionNo", r.getRevisionNo()));
        return view(revisions.findById(policyId).orElseThrow());
    }

    @Transactional
    public void deleteDraft(UUID actorId, UUID policyId) {
        PolicyRevision r = revisions.findById(policyId).orElseThrow(() -> ApiException.notFound("Policy revision"));
        lockService(r.getServiceId());
        if (!r.isDraft()) {
            throw ApiException.conflict("POLICY_PUBLISHED", "Published revisions can't be deleted");
        }
        rules.deleteByRevisionId(r.getId());
        revisions.delete(r);
        revisions.flush();
        audit.record(actorId, "POLICY_DRAFT_DELETED", "POLICY_REVISION", policyId, Map.of("revisionNo", r.getRevisionNo()));
    }

    // ------------------------------------------------------------------ publish

    /** Conflicts that would block publishing; empty when the draft can be published. */
    public List<String> publishConflicts(PolicyRevision r) {
        List<String> conflicts = new ArrayList<>();
        LocalDate today = Campus.today(clock);
        if (!r.getEffectiveDate().isAfter(today)) {
            conflicts.add("The effective date must be a future date (after " + today + ")");
        }
        List<RuleSpec> mine = specs(r.getId());
        ScheduleValidator.validate(r.getMode(), r.getDailyLimit(), mine).values().forEach(conflicts::add);
        List<PolicyRevision> published = revisions.findByServiceIdAndStatusOrderByEffectiveDateAsc(r.getServiceId(), "PUBLISHED");
        Optional<PolicyRevision> before = published.stream().filter(p -> p.getEffectiveDate().isBefore(r.getEffectiveDate()))
                .reduce((a, b) -> b);
        Optional<PolicyRevision> after = published.stream().filter(p -> p.getEffectiveDate().isAfter(r.getEffectiveDate())).findFirst();
        if (published.stream().anyMatch(p -> p.getEffectiveDate().equals(r.getEffectiveDate()))) {
            conflicts.add("Another revision is already published for " + r.getEffectiveDate());
        }
        before.map(b -> ScheduleValidator.boundaryOverlap(specs(b.getId()), mine, r.getEffectiveDate())).ifPresent(conflicts::add);
        after.map(a -> ScheduleValidator.boundaryOverlap(mine, specs(a.getId()), a.getEffectiveDate())).ifPresent(conflicts::add);
        conflicts.removeIf(java.util.Objects::isNull);
        return conflicts;
    }

    @Transactional
    public ScheduleDtos.RevisionView publish(UUID actorId, UUID policyId, String ifMatch) {
        PolicyRevision found = revisions.findById(policyId).orElseThrow(() -> ApiException.notFound("Policy revision"));
        lockService(found.getServiceId());
        PolicyRevision r = revisions.findById(policyId).orElseThrow();
        IfMatch.check(ifMatch, r.getVersion());
        if (!r.isDraft()) {
            throw ApiException.conflict("POLICY_PUBLISHED", "This revision is already published");
        }
        List<String> conflicts = publishConflicts(r);
        if (!conflicts.isEmpty()) {
            Map<String, String> fields = new LinkedHashMap<>();
            for (int i = 0; i < conflicts.size(); i++) fields.put("conflict" + (i + 1), conflicts.get(i));
            throw ApiException.unprocessable("INVALID_SCHEDULE", conflicts.get(0), fields);
        }
        r.publish(clock.instant());
        revisions.saveAndFlush(r);
        int days = materializer.materialize(r.getServiceId());
        audit.record(actorId, "POLICY_PUBLISHED", "POLICY_REVISION", r.getId(), Map.of("serviceId", r.getServiceId().toString(),
                "revisionNo", r.getRevisionNo(), "effectiveDate", r.getEffectiveDate().toString(), "daysGenerated", days));
        return view(r);
    }

    // ------------------------------------------------------------------ preview

    /** Dated sessions for a range: materialized instances where they exist, otherwise computed from revisions. */
    public ScheduleDtos.PreviewResponse sessions(UUID serviceId, LocalDate from, LocalDate to, UUID draftId) {
        requireService(serviceId);
        if (to.isBefore(from) || ChronoUnit.DAYS.between(from, to) > MAX_PREVIEW_DAYS) {
            throw ApiException.badRequest("Choose a range of at most " + MAX_PREVIEW_DAYS + " days");
        }
        PolicyRevision draft = draftId == null ? null : revisions.findById(draftId)
                .filter(d -> d.getServiceId().equals(serviceId)).orElseThrow(() -> ApiException.notFound("Policy revision"));
        List<PolicyRevision> published = revisions.findByServiceIdAndStatusOrderByEffectiveDateAsc(serviceId, "PUBLISHED");
        Map<UUID, List<RuleSpec>> cache = new LinkedHashMap<>();
        List<ScheduleDtos.DatedSession> out = new ArrayList<>();
        Map<LocalDate, Boolean> materializedDays = new LinkedHashMap<>();
        jdbc.sql("select service_date from service_day where service_id = ? and service_date between ? and ?")
                .params(serviceId, Date.valueOf(from), Date.valueOf(to))
                .query((rs, n) -> rs.getDate(1).toLocalDate()).list().forEach(d -> materializedDays.put(d, true));
        boolean draftPreview = draft != null && draft.isDraft();
        if (!draftPreview) {
            for (SessionResolver.Instance i : resolver.instances(serviceId, from, to)) {
                SessionResolver.Window w = resolver.window(i).orElse(null);
                out.add(new ScheduleDtos.DatedSession(i.serviceDate(), i.name(), i.startsAt(), i.endsAt(),
                        w == null ? null : w.mode(), w == null ? null : w.maxScans(), null, true, i.id()));
            }
        }
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            if (!draftPreview && materializedDays.containsKey(d)) continue;
            final LocalDate day = d;
            PolicyRevision rev = published.stream().filter(p -> !p.getEffectiveDate().isAfter(day)).reduce((a, b) -> b).orElse(null);
            if (draftPreview && !draft.getEffectiveDate().isAfter(d)
                    && (rev == null || !rev.getEffectiveDate().isAfter(draft.getEffectiveDate()))) {
                rev = draft;
            }
            if (rev == null) continue;
            PolicyRevision use = rev;
            List<RuleSpec> specs = cache.computeIfAbsent(use.getId(), this::specs);
            for (RuleSpec s : specs) {
                if (s.weekday() != d.getDayOfWeek().getValue()) continue;
                Integer max = switch (use.getMode()) {
                    case SESSION -> s.sessionLimit();
                    case DAILY -> use.getDailyLimit();
                    case UNLIMITED -> null;
                };
                out.add(new ScheduleDtos.DatedSession(d, s.name(), s.startsOn(d), s.endsOn(d), use.getMode(), max,
                        use.getRevisionNo(), false, null));
            }
        }
        out.sort(Comparator.comparing(ScheduleDtos.DatedSession::startsAt));
        List<String> conflicts = draftPreview ? publishConflicts(draft) : List.of();
        return new ScheduleDtos.PreviewResponse(from, to, out, conflicts);
    }

    // ------------------------------------------------------------------ helpers

    private void requireService(UUID serviceId) {
        jdbc.sql("select id from service where id = ?").param(serviceId).query(UUID.class).optional()
                .orElseThrow(() -> ApiException.notFound("Service"));
    }

    /** Exclusive lock on the service guard row (LLD p.10 step 2 and p.13). */
    public void lockService(UUID serviceId) {
        jdbc.sql("select id from service where id = ? for update").param(serviceId).query(UUID.class).optional()
                .orElseThrow(() -> ApiException.notFound("Service"));
    }
}
