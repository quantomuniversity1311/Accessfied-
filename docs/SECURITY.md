# Security review

Scope: this repository as of 2026-12-22, reviewed against LLD p.11, p.13 and p.18 and the
project brief. This is an engineering self-review by the implementer. It is **not** an independent
penetration test or audit, which the LLD's deployment gate (p.20) still requires before real student
data is used.

## 1. Controls in place, and how they were checked

| Threat (LLD p.18) | Control | Checked by |
|---|---|---|
| Forged QR, stolen code | HMAC-SHA-256 of a server key, the student and the epoch, `QA1:` base64url; only the SHA-256 is stored; permanent until an administrator resets it (epoch); account must be active; QR contents never logged | `QrTokenFormatTest`, `VerificationIT.invalidCredentials`, `revokeOrderedWithScan` |
| Repeated or concurrent use | Service and account rows locked FOR SHARE in UUID order, then the quota counter FOR UPDATE and a conditional UPDATE; idempotency reservation in the same transaction | `VerificationIT.concurrencyLimitOne` (20 → 1 grant), `concurrencyLimitTwo`, `concurrentSameKey`; load test "no extra grants" |
| Privilege escalation, IDOR | Spring Security role rules plus resource scope in services; identity taken only from the token and the QR code, never from the body | `AuthSecurityIT.roleMatrix`, `noIdor`; `ScanApiIT.noAuthorityFromBody`, `forbiddenHasNoStudentData` |
| Token theft, CSRF | 10-minute JWT (iss, aud, sub, auth_version) rechecked on every request; rotating hashed refresh tokens, where reuse revokes the family. Web: `Secure; HttpOnly; SameSite=Strict` cookies plus a CSRF token, nothing in localStorage. Native: Bearer token, refresh token in the OS secure store (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) | `AuthSecurityIT.browserLoginCookiesAndCsrf`, `refreshRotationAndReuse`, `deactivationKillsSessions`; admin-e2e and pwa-e2e inspect browser storage and cookie flags |
| Password compromise | Argon2id (Bouncy Castle; m=19 MiB, t=2, p=1, configurable); one generic 401 for a wrong ID, wrong password or inactive account; throttling per account and per IP (app) plus per IP at Nginx; temporary passwords with a forced change, enforced by the server (403 `PASSWORD_CHANGE_REQUIRED`) | `AuthSecurityIT.genericFailures`, `forcedPasswordChange`; `RateLimiterTest`; admin-e2e and mobile-jest generic error |
| QR screenshot sharing | **Not prevented by the code itself since 2026-12-23**, when the owner chose permanent codes over the LLD's 45 s ones: a copied code works until it is reset. Controls: staff compare the name and (scoped) photo, scan limits per session, admin reset | `ScanApiIT.photoIsScoped`. The app copy does not claim screenshot protection |
| Network or database outage | Fail closed: only a committed HTTP 200 decision can show green. Timeouts, 5xx and 429 show amber "unknown"; a retry reuses the same Idempotency-Key; no offline approvals | mobile-jest scanner suite; `client-test` (network and timeout → unknown); `VerificationIT.rollbackKeepsQuotaAndAttemptAtomic` |
| Sensitive data exposure | Minimum student fields. Photos are on a private volume and served only through authorized endpoints: the scanning staff member, for 10 minutes, only for decisions that reveal identity. Every API response is `no-store`. Error bodies carry only a code, a message and a correlation ID | `ScanApiIT.photoIsScoped`; production-stack smoke test (headers) |
| PWA cache | Service worker caches only content-hashed files (`/_expo/static`, `/assets`, the versioned decoder WASM). Never `/api`, HTML or photos. Logout and session expiry clear the query cache and the in-memory QR code | pwa-e2e "service worker never stores API answers"; mobile-jest "drops it at once on logout", session-end test |
| Log and audit tampering | Append-only `audit_event`: the runtime DB role has no UPDATE or DELETE; Flyway runs as a separate owner role. Safe diffs without passwords or tokens | `AdminWorkflowIT.reportsAndAudit`; DELETE refused for the runtime role on the dev stack |

Edge (Nginx):
- The PWA gets a strict CSP: `script-src 'self' 'wasm-unsafe-eval'`, no inline script, `connect-src 'self'`, `frame-ancestors 'none'`.
- Both hosts send `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` and `Permissions-Policy`. The camera is allowed only on the PWA host.
- `/actuator`, `/v3` and `/swagger-ui` return 404 from outside.
- All of this was checked against a locally built production stack (TEST-REPORT §5).

## 2. Problems found and fixed during this work

| Finding | Fix |
|---|---|
| Cookie-authenticated requests could skip CSRF (the cookie was promoted to a principal before `CsrfFilter`) | Cookie authentication now runs after the CSRF check; covered by `AuthSecurityIT.browserLoginCookiesAndCsrf` |
| Refresh-token reuse revoked the family inside the transaction that then rolled back | The revocation commits on its own; covered by `refreshRotationAndReuse` |
| The base `application.yml` had a default database password (`qa_app_dev_password`) | Removed. Only `application-dev.yml` keeps a dev default; production must set `QA_DB_PASSWORD` |
| The dev seed printed its (fictional) passwords to the log | Removed. Dev logins are documented in `docs/operations.md` instead |
| The student QR screen said a screenshot "won't get anyone in" (overclaim; LLD p.11) | Reworded to the actual behavior |
| The PWA CSP allowed `'unsafe-inline'` scripts | Removed (the export has no inline script); only `'wasm-unsafe-eval'` remains, for the QR decoder |
| The web QR decoder would have loaded its WASM from a public CDN at scan time | Self-hosted and versioned (`/zxing_reader-<version>.wasm`); CSP `connect-src 'self'` would block any CDN |
| When the DB pool was exhausted, the per-request account check (inside the security filter chain) answered 500 | `DatabaseUnavailableFilter` answers 503 `UNAVAILABLE`: never 500, and never 401, which would log users out. Unit-tested |
| A late 401 from a pre-login request could end a new session | The client ignores 401s from requests started before the latest login or logout; covered by `client-test` |
| A burst of logins exhausted the DB pool, because Argon2 ran inside the login transaction, and turned every other request, scans included, into 503 (found by the load test: 200 near-simultaneous logins) | Password checks and hashing now run outside transactions (login, change, reset), with a recheck inside the short write transaction. `PasswordHashing` caps concurrent hashes at half the CPUs and queues the rest for up to 10 s, then answers 503 "busy". Measured in the load test's login burst (TEST-REPORT §4) |

## 3. Residual risks and open items

| Item | Severity | Notes |
|---|---|---|
| No MFA for administrators | High before production | The LLD recommends it before production. Not implemented: it needs a university decision (TOTP, SSO, …) and is outside the LLD's endpoint list |
| Admin CSP allows `'unsafe-inline'` scripts | Medium | Next.js emits inline bootstrap scripts. Mitigated by no third-party origins, `connect-src 'self'`, React escaping and the CSRF tokens. Moving to nonces needs middleware and dynamic rendering |
| Copied QR codes work until reset | Owner decision 2026-12-23 (permanent codes; departs from LLD p.11) | Staff compare the name and photo, so add photos for all students; reset a leaked code from the student page |
| Rate limits are in memory, per API instance | Low (single host) | They reset on restart and aren't shared across replicas. Nginx adds a per-IP login limit |
| JWT uses one symmetric HMAC secret | Low | Rotating it logs everyone out. Keep it in a secrets manager (LLD p.20) |
| Photos and backups are not encrypted at rest by the application | Medium | Use volume or disk encryption and encrypted backups on the host |
| TLS is not configured in this repository | Required | Terminate HTTPS in front of Nginx. `QA_COOKIE_SECURE` must stay `true` |
| `npm audit` (mobile): 40 advisories (23 moderate, 17 high) | Low for the shipped app | Root packages: `plist` and `glob`/`minimatch` (Expo CLI build tooling), `parse5` (jsdom, tests only), and `css-what` (react-native-svg's selector parser, which only parses the app's own SVG). npm's suggested fixes are downgrades to Expo 52, so they don't apply. Admin and api-client: 0 advisories |
| Retention, access reviews, incident response, privacy/legal assessment | Required | University decisions (LLD p.18) |
| No independent penetration test | Required | Part of the LLD deployment gate (p.20) |
