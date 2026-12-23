package in.edu.quantumuniversity.access.common.web;

import in.edu.quantumuniversity.access.common.error.ApiException;
import java.util.Objects;

/** Optimistic edit check: clients send the version they loaded as If-Match (LLD p.15). */
public final class IfMatch {
    private IfMatch() {}

    public static long parse(String header) {
        if (header == null || header.isBlank()) {
            throw new ApiException(org.springframework.http.HttpStatus.PRECONDITION_REQUIRED, "VERSION_REQUIRED",
                    "Send the record version in the If-Match header");
        }
        String v = header.trim().replace("W/", "").replace("\"", "");
        try {
            return Long.parseLong(v);
        } catch (NumberFormatException e) {
            throw ApiException.badRequest("Invalid If-Match version");
        }
    }

    public static void check(String header, Long current) {
        if (!Objects.equals(parse(header), current)) {
            throw ApiException.conflict("EDIT_CONFLICT", "This record was changed by someone else. Reload and try again.");
        }
    }
}
