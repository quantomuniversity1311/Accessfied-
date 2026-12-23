package in.edu.quantumuniversity.access.staff;

import in.edu.quantumuniversity.access.audit.AuditService;
import in.edu.quantumuniversity.access.auth.Account;
import in.edu.quantumuniversity.access.auth.AccountRepository;
import in.edu.quantumuniversity.access.auth.AccountStatus;
import in.edu.quantumuniversity.access.auth.AuthService;
import in.edu.quantumuniversity.access.auth.RefreshTokenService;
import in.edu.quantumuniversity.access.auth.Role;
import in.edu.quantumuniversity.access.catalog.EntitlementService;
import in.edu.quantumuniversity.access.common.crypto.Tokens;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.time.Campus;
import in.edu.quantumuniversity.access.common.web.Contact;
import in.edu.quantumuniversity.access.common.web.IfMatch;
import in.edu.quantumuniversity.access.common.web.PageResponse;
import in.edu.quantumuniversity.access.student.StudentDtos;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StaffAdminService {
    private final AccountRepository accounts;
    private final StaffProfileRepository profiles;
    private final EntitlementService entitlements;
    private final RefreshTokenService refresh;
    private final AuthService auth;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final JdbcClient jdbc;
    private final Clock clock;

    public StaffAdminService(AccountRepository accounts, StaffProfileRepository profiles, EntitlementService entitlements,
                             RefreshTokenService refresh, AuthService auth, PasswordEncoder encoder, AuditService audit,
                             JdbcClient jdbc, Clock clock) {
        this.accounts = accounts;
        this.profiles = profiles;
        this.entitlements = entitlements;
        this.refresh = refresh;
        this.auth = auth;
        this.encoder = encoder;
        this.audit = audit;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public PageResponse<StaffDtos.StaffSummary> list(String q, String status, UUID serviceId, int page, int size) {
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        String where = """
                from staff_profile p join account a on a.id = p.account_id
                where (cast(:like as text) is null or lower(p.full_name) like :like escape '\\' or lower(p.staff_id) like :like escape '\\')
                  and (cast(:status as text) is null or a.status = :status)
                  and (cast(:svc as uuid) is null or exists (select 1 from staff_entitlement e where e.staff_id = p.account_id
                        and e.service_id = :svc and e.enabled))
                """;
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("like", like);
        params.put("status", status == null || status.isBlank() ? null : status);
        params.put("svc", serviceId);
        long total = jdbc.sql("select count(*) " + where).params(params).query(Long.class).single();
        Timestamp dayStart = Timestamp.from(Campus.startOfDay(Campus.today(clock)));
        List<StaffDtos.StaffSummary> items = jdbc.sql("""
                select p.account_id, p.staff_id, p.full_name, a.status, p.email, p.mobile,
                  (select string_agg(s.code, ',' order by s.code) from staff_entitlement e join service s on s.id = e.service_id
                    where e.staff_id = p.account_id and e.enabled and (e.valid_to is null or e.valid_to > now())),
                  (select count(*) from scan_attempt sa where sa.staff_id = p.account_id and sa.scanned_at >= :dayStart)
                """ + where + " order by p.staff_id limit :limit offset :offset")
                .params(params).param("dayStart", dayStart).param("limit", size).param("offset", (long) page * size)
                .query((rs, n) -> new StaffDtos.StaffSummary(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getString(4), rs.getString(5), rs.getString(6),
                        rs.getString(7) == null ? List.of() : Arrays.asList(rs.getString(7).split(",")), rs.getLong(8)))
                .list();
        return new PageResponse<>(items, page, size, total);
    }

    public StaffDtos.StaffDetail get(UUID id) {
        StaffProfile p = profiles.findById(id).orElseThrow(() -> ApiException.notFound("Staff member"));
        Account a = accounts.findById(id).orElseThrow(() -> ApiException.notFound("Staff member"));
        return new StaffDtos.StaffDetail(a.getId(), p.getStaffId(), p.getFullName(), p.getEmail(), p.getMobile(),
                a.getStatus().name(), a.isMustChangePassword(), a.getVersion(), a.getCreatedAt(), a.getUpdatedAt(),
                entitlements.list(EntitlementService.Kind.STAFF, id));
    }

    private static AccountStatus parseStatus(String s) {
        if (s == null || s.isBlank()) return AccountStatus.ACTIVE;
        try {
            return AccountStatus.valueOf(s.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw ApiException.validation("Invalid input", Map.of("status", "Use ACTIVE or INACTIVE"));
        }
    }

    @Transactional
    public StudentDtos.CreatedWithCredential<StaffDtos.StaffDetail> create(UUID actorId, StaffDtos.StaffForm f) {
        String sid = f.staffId().trim();
        String name = f.fullName().trim();
        String email = Contact.blankToNull(f.email());
        String mobile = Contact.blankToNull(f.mobile());
        Contact.require("staffId", sid, name, email, mobile);
        if (profiles.existsByStaffId(sid) || accounts.existsByLoginId(Account.normalizeLogin(sid))) {
            throw ApiException.validation("Invalid input", Map.of("staffId", "This staff ID is already used"));
        }
        AccountStatus status = parseStatus(f.status());
        String temp = Tokens.temporaryPassword();
        Instant now = clock.instant();
        UUID id = UUID.randomUUID();
        accounts.saveAndFlush(new Account(id, sid, Role.STAFF, encoder.encode(temp), status, true, now));
        profiles.saveAndFlush(new StaffProfile(id, sid, name, email, mobile));
        audit.record(actorId, "STAFF_CREATED", "STAFF", id, Map.of("staffId", sid, "status", status.name()));
        return new StudentDtos.CreatedWithCredential<>(get(id), Account.normalizeLogin(sid), temp);
    }

    @Transactional
    public StaffDtos.StaffDetail update(UUID actorId, UUID id, String ifMatch, StaffDtos.StaffForm f) {
        jdbc.sql("select id from account where id = ? for no key update").param(id).query(UUID.class).optional()
                .orElseThrow(() -> ApiException.notFound("Staff member"));
        Account a = accounts.findById(id).filter(x -> x.getRole() == Role.STAFF).orElseThrow(() -> ApiException.notFound("Staff member"));
        StaffProfile p = profiles.findById(id).orElseThrow(() -> ApiException.notFound("Staff member"));
        IfMatch.check(ifMatch, a.getVersion());
        String sid = f.staffId().trim();
        String name = f.fullName().trim();
        String email = Contact.blankToNull(f.email());
        String mobile = Contact.blankToNull(f.mobile());
        Contact.require("staffId", sid, name, email, mobile);
        AccountStatus status = f.status() == null ? a.getStatus() : parseStatus(f.status());
        Instant now = clock.instant();
        Map<String, Object> diff = new LinkedHashMap<>();
        if (!sid.equals(p.getStaffId())) {
            if (profiles.existsByStaffId(sid) || accounts.existsByLoginId(Account.normalizeLogin(sid))) {
                throw ApiException.validation("Invalid input", Map.of("staffId", "This staff ID is already used"));
            }
            diff.put("staffId", Map.of("from", p.getStaffId(), "to", sid));
            a.setLoginId(sid, now);
        }
        if (!name.equals(p.getFullName())) diff.put("fullName", "changed");
        if (!Objects.equals(email, p.getEmail())) diff.put("email", "changed");
        if (!Objects.equals(mobile, p.getMobile())) diff.put("mobile", "changed");
        if (status != a.getStatus()) {
            diff.put("status", Map.of("from", a.getStatus().name(), "to", status.name()));
            a.setStatus(status, now);
            if (status == AccountStatus.INACTIVE) refresh.revokeAll(id);
        }
        p.update(sid, name, email, mobile);
        a.touch(now);
        accounts.saveAndFlush(a);
        profiles.saveAndFlush(p);
        if (!diff.isEmpty()) {
            audit.record(actorId, diff.containsKey("status") ? "STAFF_STATUS_CHANGED" : "STAFF_UPDATED", "STAFF", id, diff);
        }
        return get(id);
    }

    @Transactional
    public StudentDtos.TemporaryCredential resetPassword(UUID actorId, UUID id) {
        String temp = auth.resetPassword(actorId, id, Role.STAFF);
        return new StudentDtos.TemporaryCredential(accounts.findById(id).orElseThrow().getLoginId(), temp);
    }
}
