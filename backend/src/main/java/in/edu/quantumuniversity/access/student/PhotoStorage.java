package in.edu.quantumuniversity.access.student;

import in.edu.quantumuniversity.access.common.config.QaProperties;
import in.edu.quantumuniversity.access.common.crypto.Tokens;
import in.edu.quantumuniversity.access.common.error.ApiException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Private photo store on a non-public volume. Keys are random; files are never served by URL,
 * only streamed by authorized endpoints with no-store caching (LLD p.18).
 */
@Component
public class PhotoStorage {
    private final Path root;
    private final long maxBytes;

    public PhotoStorage(QaProperties props) {
        this.root = Path.of(props.photos().dir()).toAbsolutePath().normalize();
        this.maxBytes = props.photos().maxBytes();
    }

    public record Photo(byte[] bytes, String contentType) {}

    public String store(byte[] bytes) {
        if (bytes.length == 0 || bytes.length > maxBytes) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "PAYLOAD_TOO_LARGE", "Photos must be at most " + (maxBytes / 1024) + " KB");
        }
        String ext = sniff(bytes);
        if (ext == null) {
            throw ApiException.validation("Invalid photo", java.util.Map.of("photo", "Use a JPEG or PNG image"));
        }
        String key = Tokens.base64Url(Tokens.randomBytes(18)) + "." + ext;
        try {
            Files.createDirectories(root);
            Files.write(resolve(key), bytes, StandardOpenOption.CREATE_NEW);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return key;
    }

    public Optional<Photo> load(String key) {
        if (key == null) return Optional.empty();
        Path p = resolve(key);
        try {
            if (!Files.isRegularFile(p)) return Optional.empty();
            return Optional.of(new Photo(Files.readAllBytes(p), key.endsWith(".png") ? "image/png" : "image/jpeg"));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public void delete(String key) {
        if (key == null) return;
        try {
            Files.deleteIfExists(resolve(key));
        } catch (IOException ignored) {
            // best effort; the key is no longer referenced
        }
    }

    private Path resolve(String key) {
        if (!key.matches("^[A-Za-z0-9_-]{24}\\.(jpg|png)$")) {
            throw ApiException.badRequest("Invalid photo key");
        }
        Path p = root.resolve(key).normalize();
        if (!p.startsWith(root)) throw ApiException.badRequest("Invalid photo key");
        return p;
    }

    /** Magic-byte check: the declared content type is never trusted. */
    static String sniff(byte[] b) {
        if (b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "jpg";
        if (b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "png";
        return null;
    }
}
