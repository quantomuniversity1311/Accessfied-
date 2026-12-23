package in.edu.quantumuniversity.access.common.web;

import jakarta.servlet.http.HttpServletRequest;

/** Remote address after Tomcat's RemoteIpValve has applied trusted proxy headers. */
public final class ClientIp {
    private ClientIp() {}

    public static String of(HttpServletRequest request) {
        return request.getRemoteAddr();
    }
}
