package in.edu.quantumuniversity.access.qr;

import static org.assertj.core.api.Assertions.assertThat;

import in.edu.quantumuniversity.access.common.crypto.Tokens;
import org.junit.jupiter.api.Test;

class QrTokenFormatTest {
    @Test
    void acceptsOnlyTheQa1FormatWith32Bytes() {
        String valid = "QA1:" + Tokens.base64Url(Tokens.randomBytes(32));
        assertThat(valid).hasSize(47);
        assertThat(QrTokenService.hashOf(valid)).isPresent().get().satisfies(h -> assertThat(h).hasSize(32));
        assertThat(QrTokenService.hashOf(null)).isEmpty();
        assertThat(QrTokenService.hashOf("")).isEmpty();
        assertThat(QrTokenService.hashOf("QA2:" + valid.substring(4))).isEmpty();
        assertThat(QrTokenService.hashOf(valid + "A")).isEmpty();
        assertThat(QrTokenService.hashOf("QA1:" + Tokens.base64Url(Tokens.randomBytes(31)))).isEmpty();
        assertThat(QrTokenService.hashOf("QA1:" + "!".repeat(43))).isEmpty();
        assertThat(QrTokenService.hashOf("https://example.com/not-a-student-code")).isEmpty();
    }

    @Test
    void tokenContainsNoPersonalData() {
        String token = "QA1:" + Tokens.base64Url(Tokens.randomBytes(32));
        assertThat(token).doesNotContain("QU2").doesNotContainIgnoringCase("student");
    }

    @Test
    void temporaryPasswordsMeetThePolicy() {
        for (int i = 0; i < 200; i++) {
            String p = Tokens.temporaryPassword();
            assertThat(p).hasSize(12).containsPattern("[0-9]");
        }
    }
}
