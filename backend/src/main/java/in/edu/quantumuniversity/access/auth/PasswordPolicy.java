package in.edu.quantumuniversity.access.auth;

import in.edu.quantumuniversity.access.common.error.ApiException;
import java.util.Map;

/** At least 8 characters with a number (matches the app's password rules), at most 128, not the login ID. */
public final class PasswordPolicy {
    private PasswordPolicy() {}

    public static void check(String password, String loginId, String field) {
        String problem = null;
        if (password == null || password.length() < 8) {
            problem = "Use at least 8 characters";
        } else if (password.length() > 128) {
            problem = "Use at most 128 characters";
        } else if (password.chars().noneMatch(Character::isDigit)) {
            problem = "Include at least one number";
        } else if (loginId != null && password.trim().equalsIgnoreCase(loginId.trim())) {
            problem = "Don't use your ID as your password";
        }
        if (problem != null) {
            throw ApiException.validation("Invalid password", Map.of(field, problem));
        }
    }
}
