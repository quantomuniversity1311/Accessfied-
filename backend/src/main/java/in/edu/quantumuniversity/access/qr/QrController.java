package in.edu.quantumuniversity.access.qr;

import in.edu.quantumuniversity.access.auth.AccountPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me")
@Tag(name = "Student")
public class QrController {
    private final QrTokenService qr;

    public QrController(QrTokenService qr) {
        this.qr = qr;
    }

    @PostMapping("/qr-token")
    @Operation(summary = "The authenticated student's permanent QR token (no-store); it changes only when an administrator resets it")
    public ResponseEntity<QrTokenService.IssuedToken> issue(@AuthenticationPrincipal AccountPrincipal principal) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).header("Pragma", "no-cache")
                .body(qr.issue(principal.accountId()));
    }
}
