package in.edu.quantumuniversity.access.student;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import in.edu.quantumuniversity.access.catalog.EntitlementDtos;
import in.edu.quantumuniversity.access.catalog.EntitlementService;
import in.edu.quantumuniversity.access.common.error.ApiException;
import in.edu.quantumuniversity.access.common.web.NoStore;
import in.edu.quantumuniversity.access.common.web.PageResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/admin/students")
@Tag(name = "Admin: students")
public class StudentAdminController {
    private final StudentAdminService students;
    private final EntitlementService entitlements;

    public StudentAdminController(StudentAdminService students, EntitlementService entitlements) {
        this.students = students;
        this.entitlements = entitlements;
    }

    @GetMapping
    public PageResponse<StudentDtos.StudentSummary> list(@RequestParam(required = false) String q,
                                                         @RequestParam(required = false) String status,
                                                         @RequestParam(required = false) UUID serviceId,
                                                         @RequestParam(defaultValue = "0") int page,
                                                         @RequestParam(defaultValue = "25") int size) {
        if (page < 0 || size < 1 || size > 200) throw ApiException.badRequest("page >= 0 and 1 <= size <= 200");
        if (q != null && q.length() > 100) throw ApiException.badRequest("Search is too long");
        return students.list(q, status, serviceId, page, size);
    }

    @PostMapping
    public ResponseEntity<StudentDtos.CreatedWithCredential<StudentDtos.StudentDetail>> create(
            @AuthenticationPrincipal AccountPrincipal p, @Valid @RequestBody StudentDtos.StudentForm body) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(students.create(p.accountId(), body));
    }

    @GetMapping("/{id}")
    public StudentDtos.StudentDetail get(@PathVariable UUID id) {
        return students.get(id);
    }

    @PatchMapping("/{id}")
    public StudentDtos.StudentDetail update(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                            @RequestHeader(value = "If-Match", required = false) String ifMatch,
                                            @Valid @RequestBody StudentDtos.StudentForm body) {
        return students.update(p.accountId(), id, ifMatch, body);
    }

    @PostMapping("/{id}/revoke-qr")
    public ResponseEntity<Void> revokeQr(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id) {
        students.revokeQr(p.accountId(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/reset-password")
    public ResponseEntity<StudentDtos.TemporaryCredential> resetPassword(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(students.resetPassword(p.accountId(), id));
    }

    @PutMapping("/{id}/services/{serviceId}")
    public EntitlementDtos.Assignment assign(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                             @PathVariable UUID serviceId, @RequestBody EntitlementDtos.AssignmentRequest body) {
        return entitlements.put(p.accountId(), EntitlementService.Kind.STUDENT, id, serviceId, body);
    }

    @PutMapping(value = "/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Void> setPhoto(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id,
                                         @RequestPart("photo") MultipartFile photo) throws IOException {
        students.setPhoto(p.accountId(), id, photo.getBytes());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}/photo")
    public ResponseEntity<Void> deletePhoto(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID id) {
        students.deletePhoto(p.accountId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/photo")
    public ResponseEntity<byte[]> photo(@PathVariable UUID id) {
        PhotoStorage.Photo photo = students.photo(id).orElseThrow(() -> ApiException.notFound("Photo"));
        return NoStore.image(photo.bytes(), photo.contentType());
    }
}
