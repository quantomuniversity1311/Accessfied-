package in.edu.quantumuniversity.access.auth;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.util.matcher.RequestMatcher;

@Configuration
@EnableWebSecurity
public class SecurityConfig {
    private static final String[] ROLES = {"ADMIN", "STUDENT", "STAFF"};

    /**
     * API documentation (enabled with QA_API_DOCS; off by default outside dev). Read-only, no credentials,
     * with a CSP loose enough for the Swagger UI's own static assets.
     */
    @Bean
    @Order(1)
    public SecurityFilterChain apiDocs(HttpSecurity http) throws Exception {
        http.securityMatcher("/v3/api-docs", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html")
            .csrf(c -> c.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .requestCache(r -> r.disable())
            .headers(h -> h
                    .frameOptions(f -> f.deny())
                    .referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER))
                    .contentSecurityPolicy(c -> c.policyDirectives(
                            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'")))
            .authorizeHttpRequests(a -> a.requestMatchers(HttpMethod.GET).permitAll().anyRequest().denyAll());
        return http.build();
    }

    @Bean
    @Order(2)
    public SecurityFilterChain api(HttpSecurity http, JwtService jwt, PrincipalConverter converter,
                                   JsonSecurityHandlers handlers) throws Exception {
        CookieCsrfTokenRepository csrfRepo = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrfRepo.setCookiePath("/");
        csrfRepo.setCookieCustomizer(c -> c.sameSite("Strict"));
        CsrfTokenRequestAttributeHandler csrfHandler = new CsrfTokenRequestAttributeHandler();
        csrfHandler.setCsrfRequestAttributeName(null);

        // CSRF applies to cookie-authenticated browser requests. Native clients authenticate with a
        // Bearer header or the custom X-QA-Client header, which a cross-site page cannot send.
        RequestMatcher csrfRequired = req -> JsonSecurityHandlers.isMutating(req)
                && req.getHeader(HttpHeaders.AUTHORIZATION) == null
                && !AuthCookies.isNative(req);

        http
            .csrf(c -> c.csrfTokenRepository(csrfRepo)
                    .csrfTokenRequestHandler(csrfHandler)
                    .requireCsrfProtectionMatcher(csrfRequired))
            .cors(c -> c.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .httpBasic(b -> b.disable())
            .formLogin(f -> f.disable())
            .logout(l -> l.disable())
            .requestCache(r -> r.disable())
            .headers(h -> h
                    .contentTypeOptions(c -> {})
                    .frameOptions(f -> f.deny())
                    .referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER))
                    .contentSecurityPolicy(c -> c.policyDirectives("default-src 'none'; frame-ancestors 'none'")))
            .authorizeHttpRequests(a -> a
                    .requestMatchers(HttpMethod.POST, "/api/v1/auth/login", "/api/v1/auth/refresh").permitAll()
                    .requestMatchers(HttpMethod.GET, "/api/v1/auth/csrf").permitAll()
                    .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                    .requestMatchers("/error").permitAll()
                    // Reachable while a forced password change is pending.
                    .requestMatchers(HttpMethod.GET, "/api/v1/me").authenticated()
                    .requestMatchers(HttpMethod.POST, "/api/v1/auth/change-password", "/api/v1/auth/logout").authenticated()
                    .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                    .requestMatchers("/api/v1/scans/**").hasRole("STAFF")
                    .requestMatchers(HttpMethod.POST, "/api/v1/me/qr-token").hasRole("STUDENT")
                    .requestMatchers(HttpMethod.GET, "/api/v1/me/photo").hasRole("STUDENT")
                    .requestMatchers("/api/v1/**").hasAnyRole(ROLES)
                    .anyRequest().denyAll())
            .oauth2ResourceServer(o -> o
                    .bearerTokenResolver(new QaBearerTokenResolver())
                    .authenticationEntryPoint(handlers.entryPoint())
                    .accessDeniedHandler(handlers.deniedHandler())
                    .jwt(j -> j.decoder(jwt.decoder()).jwtAuthenticationConverter(converter)))
            // After CsrfFilter, before bearer authentication: see QaBearerTokenResolver.
            .addFilterAfter(new CookieBearerFilter(), CsrfFilter.class)
            // Wraps bearer authentication, whose account lookup can fail when the database is unavailable.
            .addFilterBefore(new DatabaseUnavailableFilter(), CsrfFilter.class)
            .exceptionHandling(e -> e
                    .authenticationEntryPoint(handlers.entryPoint())
                    .accessDeniedHandler(handlers.deniedHandler()));
        return http.build();
    }
}
