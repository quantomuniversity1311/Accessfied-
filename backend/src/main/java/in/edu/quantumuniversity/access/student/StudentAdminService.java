package in.edu.quantumuniversity.access.student;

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
import in.edu.quantumuniversity.access.common.web.Contact;
import in.edu.quantumuniversity.access.common.web.IfMatch;
import in.edu.quantumuniversity.access.common.web.PageResponse;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StudentAdminService {
    private final AccountRepository accounts;
    private final StudentProfileRepository profiles;
    private final EntitlementService entitlements;
    private final RefreshTokenService refresh;
    private final AuthService auth;
    private final PasswordEncoder encoder;
    private final PhotoStorage photos;
    private final AuditService audit;
    private final JdbcClient jdbc;
    private final Clock clock;

    public StudentAdminService(AccountRepository accounts, StudentProfileRepository profiles, EntitlementService entitlements,
                               RefreshTokenService refresh, AuthService auth, PasswordEncoder encoder, PhotoStorage photos,
                               AuditService audit, JdbcClient jdbc, Clock clock) {
        this.accounts = accounts;
        this.profiles = profiles;
        this.entitlements = entitlements;
        this.refresh = refresh;
        this.auth = auth;
        this.encoder = encoder;
        this.photos = photos;
        this.audit = audit;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public PageResponse<StudentDtos.StudentSummary> list(String q, String status, UUID serviceId, int page, int size) {
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        String where = """
                from student_profile p join account a on a.id = p.account_id
                where (cast(:like as text) is null or lower(p.full_name) like :like escape '\\' or lower(p.student_id) like :like escape '\\')
                  and (cast(:status as text) is null or a.status = :status)
                  and (cast(:svc as uuid) is null or exists (select 1 from student_entitlement e where e.student_id = p.account_id
                        and e.service_id = :svc and e.enabled))
                """;
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("like", like);
        params.put("status", status == null || status.isBlank() ? null : status);
        params.put("svc", serviceId);
        long total = jdbc.sql("select count(*) " + where).params(params).query(Long.class).single();
        List<StudentDtos.StudentSummary> items = jdbc.sql("""
                select p.account_id, p.student_id, p.full_name, a.status, p.email, p.mobile, p.photo_key is not null,
                  (select string_agg(s.code, ',' order by s.code) from student_entitlement e join service s on s.id = e.service_id
                    where e.student_id = p.account_id and e.enabled and (e.valid_to is null or e.valid_to > now()))
                """ + where + " order by p.student_id limit :limit offset :offset")
                .params(params).param("limit", size).param("offset", (long) page * size)
                .query((rs, n) -> new StudentDtos.StudentSummary(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getString(4), rs.getString(5), rs.getString(6), rs.getBoolean(7),
                        rs.getString(8) == null ? List.of() : Arrays.asList(rs.getString(8).split(","))))
                .list();
        return new PageResponse<>(items, page, size, total);
    }

    public StudentDtos.StudentDetail get(UUID id) {
        StudentProfile p = profiles.findById(id).orElseThrow(() -> ApiException.notFound("Student"));
        Account a = accounts.findById(id).orElseThrow(() -> ApiException.notFound("Student"));
        return new StudentDtos.StudentDetail(a.getId(), p.getStudentId(), p.getFullName(), p.getEmail(), p.getMobile(),
                a.getStatus().name(), p.getPhotoKey() != null, a.isMustChangePassword(), a.getVersion(), a.getCreatedAt(),
                a.getUpdatedAt(), entitlements.list(EntitlementService.Kind.STUDENT, id));
    }

    private static AccountStatus parseStatus(String s) {
        if (s == null || s.isBlank()) return AccountStatus.ACTIVE;
        try {
            return AccountStatus.valueOf(s.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw ApiException.validation("Invalid input", Map.of("status", "Use ACTIVE or INACTIVE"));
        }
    }

    /** Creates a student with a one-time temporary password (returned once, never stored or audited). */
    @Transactional
    public StudentDtos.CreatedWithCredential<StudentDtos.StudentDetail> create(UUID actorId, StudentDtos.StudentForm f) {
        String sid = f.studentId().trim();
        String name = f.fullName().trim();
        String email = Contact.blankToNull(f.email());
        String mobile = Contact.blankToNull(f.mobile());
        Contact.require("studentId", sid, name, email, mobile);
        AccountStatus status = parseStatus(f.status());
        String temp = Tokens.temporaryPassword();
        UUID id = provision(sid, name, email, mobile, status, encoder.encode(temp));
        audit.record(actorId, "STUDENT_CREATED", "STUDENT", id, Map.of("studentId", sid, "status", status.name()));
        return new StudentDtos.CreatedWithCredential<>(get(id), Account.normalizeLogin(sid), temp);
    }

    /** Shared by create and import. The student ID is also the login ID (case-normalized). */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public UUID provision(String studentId, String name, String email, String mobile, AccountStatus status, String passwordHash) {
        if (profiles.existsByStudentId(studentId) || accounts.existsByLoginId(Account.normalizeLogin(studentId))) {
            throw ApiException.validation("Invalid input", Map.of("studentId", "This student ID is already used"));
        }
        Instant now = clock.instant();
        UUID id = UUID.randomUUID();
        accounts.saveAndFlush(new Account(id, studentId, Role.STUDENT, passwordHash, status, true, now));
        profiles.saveAndFlush(new StudentProfile(id, studentId, name, email, mobile));
        return id;
    }

    @Transactional
    public StudentDtos.StudentDetail update(UUID actorId, UUID id, String ifMatch, StudentDtos.StudentForm f) {
        jdbc.sql("select id from account where id = ? for no key update").param(id).query(UUID.class).optional()
                .orElseThrow(() -> ApiException.notFound("Student"));
        Account a = accounts.findById(id).filter(x -> x.getRole() == Role.STUDENT).orElseThrow(() -> ApiException.notFound("Student"));
        StudentProfile p = profiles.findById(id).orElseThrow(() -> ApiException.notFound("Student"));
        IfMatch.check(ifMatch, a.getVersion());
        String sid = f.studentId().trim();
        String name = f.fullName().trim();
        String email = Contact.blankToNull(f.email());
        String mobile = Contact.blankToNull(f.mobile());
        Contact.require("studentId", sid, name, email, mobile);
        AccountStatus status = f.status() == null ? a.getStatus() : parseStatus(f.status());
        Map<String, Object> diff = new LinkedHashMap<>();
        Instant now = clock.instant();
        if (!sid.equals(p.getStudentId())) {
            if (profiles.existsByStudentId(sid) || accounts.existsByLoginId(Account.normalizeLogin(sid))) {
                throw ApiException.validation("Invalid input", Map.of("studentId", "This student ID is already used"));
            }
            diff.put("studentId", Map.of("from", p.getStudentId(), "to", sid));
            a.setLoginId(sid, now);
        }
        if (!name.equals(p.getFullName())) diff.put("fullName", "changed");
        if (!java.util.Objects.equals(email, p.getEmail())) diff.put("email", "changed");
        if (!java.util.Objects.equals(mobile, p.getMobile())) diff.put("mobile", "changed");
        if (status != a.getStatus()) {
            diff.put("status", Map.of("from", a.getStatus().name(), "to", status.name()));
            a.setStatus(status, now);
            if (status == AccountStatus.INACTIVE) {
                refresh.revokeAll(id);
            }
        }
        p.update(sid, name, email, mobile);
        a.touch(now);
        accounts.saveAndFlush(a);
        profiles.saveAndFlush(p);
        if (!diff.isEmpty()) {
            audit.record(actorId, diff.containsKey("status") ? "STUDENT_STATUS_CHANGED" : "STUDENT_UPDATED", "STUDENT", id, diff);
        }
        return get(id);
    }

    /**
     * Increments qr_epoch under the account guard lock: the old code stops verifying and the
     * student gets a new permanent one. Old hashes stay, so a scan of an old copy is reported as revoked.
     */
    @Transactional
    public void revokeQr(UUID actorId, UUID id) {
        jdbc.sql("select a.id from account a join student_profile p on p.account_id = a.id where a.id = ? for no key update of a")
                .param(id).query(UUID.class).optional().orElseThrow(() -> ApiException.notFound("Student"));
        int epoch = jdbc.sql("update student_profile set qr_epoch = qr_epoch + 1 where account_id = ? returning qr_epoch")
                .param(id).query(Integer.class).single();
        audit.record(actorId, "QR_REVOKED", "STUDENT", id, Map.of("epoch", epoch));
    }

    @Transactional
    public StudentDtos.TemporaryCredential resetPassword(UUID actorId, UUID id) {
        String temp = auth.resetPassword(actorId, id, Role.STUDENT);
        return new StudentDtos.TemporaryCredential(accounts.findById(id).orElseThrow().getLoginId(), temp);
    }

    @Transactional
    public void setPhoto(UUID actorId, UUID id, byte[] bytes) {
        StudentProfile p = profiles.findById(id).orElseThrow(() -> ApiException.notFound("Student"));
        String old = p.getPhotoKey();
        p.setPhotoKey(photos.store(bytes));
        profiles.saveAndFlush(p);
        photos.delete(old);
        audit.record(actorId, "STUDENT_PHOTO_SET", "STUDENT", id, null);
    }

    @Transactional
    public void deletePhoto(UUID actorId, UUID id) {
        StudentProfile p = profiles.findById(id).orElseThrow(() -> ApiException.notFound("Student"));
        String old = p.getPhotoKey();
        if (old != null) {
            p.setPhotoKey(null);
            profiles.saveAndFlush(p);
            photos.delete(old);
            audit.record(actorId, "STUDENT_PHOTO_REMOVED", "STUDENT", id, null);
        }
    }

    public java.util.Optional<PhotoStorage.Photo> photo(UUID id) {
        return profiles.findById(id).flatMap(p -> photos.load(p.getPhotoKey()));
    }
}
