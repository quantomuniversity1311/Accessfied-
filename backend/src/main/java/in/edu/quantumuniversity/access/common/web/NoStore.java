package in.edu.quantumuniversity.access.common.web;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

public final class NoStore {
    private NoStore() {}

    public static ResponseEntity<byte[]> image(byte[] bytes, String contentType) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate())
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType(contentType)).body(bytes);
    }
}
