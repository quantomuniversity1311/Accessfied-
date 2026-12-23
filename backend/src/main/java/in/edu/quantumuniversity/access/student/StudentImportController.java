package in.edu.quantumuniversity.access.student;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.io.IOException;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/admin/students/import")
@Tag(name = "Admin: student import")
public class StudentImportController {
    private final StudentImportService imports;

    public StudentImportController(StudentImportService imports) {
        this.imports = imports;
    }

    public record CommitRequest(Boolean applyServices) {}

    @PostMapping(value = "/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public StudentImportService.Preview preview(@AuthenticationPrincipal AccountPrincipal p,
                                                @RequestPart("file") MultipartFile file) throws IOException {
        return imports.preview(p.accountId(), file.getOriginalFilename(), file.getBytes());
    }

    @PostMapping("/{jobId}/commit")
    public StudentImportService.CommitResult commit(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID jobId,
                                                    @RequestBody(required = false) CommitRequest body) {
        return imports.commit(p.accountId(), jobId, body != null && Boolean.TRUE.equals(body.applyServices()));
    }

    @PostMapping("/{jobId}/credentials")
    public ResponseEntity<byte[]> credentials(@AuthenticationPrincipal AccountPrincipal p, @PathVariable UUID jobId) throws IOException {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("credentials_" + jobId + ".csv").build().toString())
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(imports.issueCredentials(p.accountId(), jobId));
    }
}
