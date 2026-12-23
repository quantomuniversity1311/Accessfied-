package in.edu.quantumuniversity.access.common.web;

import in.edu.quantumuniversity.access.common.error.ApiException;
import java.util.Map;
import java.util.regex.Pattern;

/** Validation for identity fields shared by students, staff and imports. */
public final class Contact {
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]{1,64}@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final Pattern MOBILE = Pattern.compile("^\\+?[0-9][0-9 ()-]{5,22}$");
    private static final Pattern ID = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_./-]{0,31}$");

    private Contact() {}

    public static String blankToNull(String s) {
        return s == null || s.trim().isEmpty() ? null : s.trim();
    }

    /** Returns an error message or null. IDs are strings: leading zeros are preserved. */
    public static String idProblem(String id) {
        if (id == null || id.isEmpty()) return "Required";
        if (id.length() > 32) return "Use at most 32 characters";
        if (!ID.matcher(id).matches()) return "Use letters, digits and - _ . / only";
        return null;
    }

    public static String nameProblem(String name) {
        if (name == null || name.isEmpty()) return "Required";
        if (name.length() > 150) return "Use at most 150 characters";
        return null;
    }

    public static String emailProblem(String email) {
        if (email == null) return null;
        if (email.length() > 254 || !EMAIL.matcher(email).matches()) return "Enter a valid email address";
        return null;
    }

    public static String mobileProblem(String mobile) {
        if (mobile == null) return null;
        if (mobile.length() > 24 || !MOBILE.matcher(mobile).matches()) return "Enter a valid mobile number";
        return null;
    }

    public static void require(String idField, String id, String name, String email, String mobile) {
        Map<String, String> f = new java.util.LinkedHashMap<>();
        put(f, idField, idProblem(id));
        put(f, "fullName", nameProblem(name));
        put(f, "email", emailProblem(email));
        put(f, "mobile", mobileProblem(mobile));
        if (!f.isEmpty()) {
            throw ApiException.validation("Invalid input", f);
        }
    }

    private static void put(Map<String, String> f, String k, String v) {
        if (v != null) f.put(k, v);
    }
}
