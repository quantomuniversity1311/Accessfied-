# Traceability matrix: LLD v1.0 → code → evidence

Source: *Quantum Access Low-Level Design v1.0* (21 Dec 2026), copy in `docs/spec/`. Page numbers are the LLD's.

Status:
- **Verified** means an automated test exercises it and the result is in `docs/TEST-REPORT.md`.
- **Implemented** means the code exists, and it was checked by build, typecheck or a manual or visual check, but no automated test covers it.
- **Partial** and **Not done** are explained in the row and in `docs/LIMITATIONS.md`.

Test references:
- `VerificationIT`, `AuthSecurityIT`, `AdminWorkflowIT`, `ScanApiIT` and `ScheduleValidatorTest` are backend tests under `backend/src/test/java`.
- *admin-e2e* is `apps/admin/e2e`; *pwa-e2e* is `apps/mobile/e2e`.
- *mobile-jest* is `apps/mobile/__tests__`; *client-test* is `packages/api-client/test`.
- *load* is `infra/loadtest/scan-load.mjs`.

## p.2 Scope

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| One admin dashboard; one shared student/staff app (Android, iOS, PWA) | `apps/admin`, `apps/mobile` | admin-e2e, pwa-e2e, mobile-jest | Verified (web). Native builds **not run on devices** |
| Configurable services; Mess, Transport and Parking as initial services; Hostel as just another service | `service` table, `/admin/services`; dev seed has all four | `AdminWorkflowIT.servicesCrud` | Verified |
| Excluded: hostel rooms, menus, bus routes, parking slots, academic data, GPS, payments, attendance, complaints, ERP, separate apps, offline authorization | No such tables, fields or screens. The student form only has ID, name, email, mobile, status and photo | Schema review (`db/migration`) | Verified by review |

## p.3–4 Architecture, modules, authorization

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| Modular monolith with packages auth, student, staff, catalog, schedule, qr, scan, report, audit | `backend/src/main/java/.../access/*` | Build | Implemented |
| Nginx same-origin `/api` on the web; request size, rate and timeout controls | `infra/nginx` (`client_max_body_size 11m`, login `limit_req`, `proxy_read_timeout 15s`) | Local production-stack smoke test (TEST-REPORT §5) | Verified |
| Controllers never make access decisions; role matrix enforced on the server | Services check role and scope; `SecurityConfig` | `AuthSecurityIT.roleMatrix`, `noIdor`; `ScanApiIT.forbiddenHasNoStudentData` | Verified |
| Admin created by explicit bootstrap; no self-registration | `QA_BOOTSTRAP_ADMIN_*`, no signup endpoint | Production-stack smoke test (bootstrap admin forced to change password) | Verified |
| No Redis, microservices or Kubernetes | Postgres-only; single-host Compose | — | Verified by review |

## p.5 Admin dashboard

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| `/login`: branding, generic error, forced change on first login | `apps/admin/src/app/login` | admin-e2e "wrong password shows the generic error…" | Verified |
| `/dashboard`: today (IST) KPIs, per-service counts, recent activity | `(app)/dashboard` | admin-e2e "every admin screen loads…"; screenshot | Verified |
| `/students`: search, pagination, add/edit/status, import, bulk assign; no academic filters | `(app)/students`, `students/import` | admin-e2e "adding a student…"; `AdminWorkflowIT.studentLifecycle`, `importWorkflow`, `bulkAssignment` | Verified |
| `/students/:id`: details, assigned services with dates, revoke QR, history | `(app)/students/[id]` | `AdminWorkflowIT.studentLifecycle` (API); page load in admin-e2e | Verified |
| `/services`: CRUD, active status, policy mode, archive instead of delete | `(app)/services` | `AdminWorkflowIT.servicesCrud` | Verified |
| `/services/:id/schedule`: weekly draft, limits, effective date, dated preview, overlap blocked | `services/[id]/schedule` | admin-e2e "schedule validation blocks overlapping…"; `AdminWorkflowIT.scheduleLifecycle`; `ScheduleValidatorTest` | Verified |
| `/staff`: create/edit, reset credentials, status, assign services | `(app)/staff`, `staff/[id]` | Page load in admin-e2e; role matrix in `AuthSecurityIT` | Verified (API); UI by page load |
| `/reports`: filters, pagination, export | `(app)/reports` | `AdminWorkflowIT.reportsAndAudit` | Verified |
| `/audit`: read-only list, details, controlled export | `(app)/audit`; `GET /admin/audit-events`, `/export` | `AdminWorkflowIT.reportsAndAudit` | Verified |
| `/settings`: account security, campus timezone shown | `(app)/settings` | Page load in admin-e2e | Implemented |
| Field errors, confirm deactivate/revoke, keep input on error, no double submit, success only after commit, import row errors | Admin forms and dialogs | admin-e2e (student add, schedule validation) | Partial: the main flows are tested, not every form |

## p.6 Student and staff app

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| Login; role comes from the server; no role picker | `(auth)/login.tsx`, `store/auth.ts` | mobile-jest "login: the server decides the side" (3 tests); pwa-e2e | Verified |
| Student home: name, ID, QR shortcut, active services, next session | `student/(tabs)/index.tsx` | mobile-jest "opens the student side…"; pwa-e2e screenshot | Verified |
| QR: high contrast, hidden when unavailable (countdown and refresh removed with permanent codes, 2026-12-23) | `api/qrToken.ts`, `PassCard`, `qr.tsx`, `qr-full.tsx` | mobile-jest "student code loop", "shows no code while offline"; pwa-e2e (live code) | Verified |
| Services and detail: timings, status, remaining quota, next opening | `services.tsx`, `service/[id].tsx` | mobile-jest mapping tests; `ScanApiIT.studentReadModels` | Verified |
| Student history: own scans, service/date filters, decision and reason | `student/(tabs)/history.tsx`, `GET /me/scans` | `ScanApiIT.studentReadModels` (own-only); page load in pwa-e2e | Verified (API); UI by page load |
| Profile: change password, logout | `profile.tsx`, `change-password.tsx` | mobile-jest forced change; session-end test | Verified |
| Staff home: assigned service selector, current session, own counts, Scan action | `staff/(tabs)/index.tsx` | mobile-jest "opens the staff side…"; pwa-e2e screenshot | Verified |
| Scanner: camera QR-only, permission state, one request in flight, service locked during request, torch if available | `staff/(tabs)/scan.tsx`, `hooks/useScanner.ts` | mobile-jest "ignores codes while a request is in flight"; pwa-e2e real camera-stream scan | Verified on Chromium. Torch is native-only and **untested on devices** |
| Result: green, red or amber; permitted identity and photo; reason; Scan next; replay marked as duplicate | `VerdictView.tsx` (shown in place on the scan screen, not as a separate `/result` route) | mobile-jest mapping and scanner tests; pwa-e2e verdict | Verified |
| State machine IDLE → CAMERA_READY → SUBMITTING → GRANTED/DENIED/UNKNOWN → SCAN_NEXT; callbacks blocked while submitting; UNKNOWN retries only with the same request ID; a network error is never approval | `useScanner.ts`, `verifyAttempt` | mobile-jest scanner suite (8 tests) and screens "unknown outcome as amber, then retries with the same request ID" | Verified |
| Camera requested only on the scanner screen (web); browser decoder fallback | `scan.tsx`, `platform/qrDecoder.web.ts` (self-hosted ZXing WASM) | pwa-e2e camera test (fake media stream; this Chromium has no native `BarcodeDetector`, so the ZXing WASM fallback decoded it) | Verified on Chromium via the WASM fallback. Native `BarcodeDetector`, Safari and iOS **untested** |
| Native secure storage; web HttpOnly cookies; no localStorage | `api/client.ts` (`expo-secure-store` WHEN_UNLOCKED_THIS_DEVICE_ONLY) | pwa-e2e "credentials stay in HttpOnly cookies" (inspects web storage); `AuthSecurityIT.browserLoginCookiesAndCsrf` | Verified (web); native storage **untested on devices** |
| Torch, brightness and haptics disabled where unsupported | `scan.tsx` (`TORCH` on native only), `useScreenBrightness`, `useScanFeedback` | Typecheck and review | Implemented |
| TanStack Query; no sensitive persistent PWA caching | `api/queryClient.ts`; `public/sw.js` caches only hashed static files | pwa-e2e "the service worker never stores API answers" | Verified |

## p.7–9 Data model and schema

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| Tables, keys, constraints, CHECKs and indexes as specified (account … import_job, scan_request) | `backend/src/main/resources/db/migration` | Flyway runs in every integration test on PostgreSQL 18 | Verified |
| Case-normalized login_id; student_id keeps leading zeros | Migrations; `StudentService` | `AdminWorkflowIT.studentLifecycle`, `importWorkflow` | Verified |
| Half-open validity, one current assignment per pair | Entitlement queries; UQ constraints | `VerificationIT.businessDenials` | Verified |
| Published policies immutable; scans record the resolved session | `policy_revision`, `session_instance.name_snapshot` | `AdminWorkflowIT.scheduleLifecycle` | Verified |
| Raw QR token never stored (SHA-256 only) | `qr_token.token_hash` | `QrTokenFormatTest` | Verified |
| Restrictive foreign keys (no cascade delete of history) | Migrations | Review | Implemented |

## p.10 Business rules

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| Asia/Kolkata campus timezone; timestamptz everywhere | `QaProperties`, `Clock` | `VerificationIT.overnightAndRollover`; mobile-jest campus time | Verified |
| SESSION, DAILY and UNLIMITED semantics | `VerificationService`, `quota_window` | `VerificationIT.configurableLimits` | Verified |
| Draft validation: positive limits, duration, no overlap including midnight carry-over | `ScheduleValidator` | `ScheduleValidatorTest` (9 tests) | Verified |
| Publish only for a future effective date; lock the service; no edits to active or past days | `PolicyService` | `AdminWorkflowIT.scheduleLifecycle` | Verified |
| Materialize 14 days, idempotently | `Materializer`, `ScheduleJobs` (00:05 IST) | `AdminWorkflowIT.scheduleLifecycle` | Verified |
| Resolve: one instant after locks, current and preceding IST dates, start ≤ now < end, fail closed | `VerificationService` | `VerificationIT.timeBounds`, `overnightAndRollover`, `businessDenials` (no schedule) | Verified |

## p.11 Identity and QR

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| Admin provisioning with temporary password and forced change | `StudentService`, `StaffService` | `AuthSecurityIT.forcedPasswordChange`; mobile-jest forced change | Verified |
| 10-minute JWT (iss, aud, sub, auth_version); rotating hashed 7-day refresh, revoke family on reuse, reset or deactivation; recheck status on every request | `auth/*` | `AuthSecurityIT.refreshRotationAndReuse`, `deactivationKillsSessions` | Verified |
| QR issuance: active student with password set, rate limit, 32 bytes, `QA1:` base64url, SHA-256 stored, returns serverTime. **Changed by owner decision 2026-12-23:** one permanent code per student instead of a 45 s TTL | `QrTokenService`, `V3__permanent_student_qr.sql` | `VerificationIT.permanentCode`; mobile-jest QR loop | Verified |
| Periodic check for a reset code (was: refresh before expiry), foreground only; no client-clock trust; no QR in storage | `api/qrToken.ts`, `serverClock.ts` | mobile-jest | Verified |
| Resolve and revoke: format, hash, expiry, epoch, active account; revoke bumps the epoch | `QrTokenService`, `/admin/students/{id}/revoke-qr` | `VerificationIT.invalidCredentials`, `revokeOrderedWithScan` | Verified |
| Web Secure/HttpOnly/SameSite cookies and CSRF; native bearer | `AuthCookies`, `SecurityConfig` | `AuthSecurityIT.browserLoginCookiesAndCsrf`; pwa-e2e cookie check | Verified |

## p.12–13 Verification and transactions

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| Validation order; unauthorized staff see no identity | `VerificationService.decide` | `VerificationIT.unauthorizedStaff`; `ScanApiIT.forbiddenHasNoStudentData` | Verified |
| Transaction: service then accounts FOR SHARE (UUID order); reserve request; fingerprint; fresh instant; counter FOR UPDATE; conditional UPDATE; attempt persisted; commit, then answer | `VerificationService` | `VerificationIT` (15 tests) | Verified |
| 20 concurrent requests at limit 1: exactly 1 grant, used_count = 1; limit 2 | — | `VerificationIT.concurrencyLimitOne`, `concurrencyLimitTwo` | Verified |
| Idempotency: same key and payload replays; different payload gives 409; concurrent same key gives one decision | `scan_request` | `VerificationIT.idempotency`, `concurrentSameKey`; `ScanApiIT.idempotencyHeader` | Verified |
| Commit failure returns unknown, never green | Rollback; 503 mapping (including during authentication: `DatabaseUnavailableFilter`); app UNKNOWN | `VerificationIT.rollbackKeepsQuotaAndAttemptAtomic`; `DatabaseUnavailableFilterTest`; mobile-jest "server failure into unknown" | Verified |
| Retry transient conflicts with bounded backoff and the same request ID | `VerificationService.verify` (bounded attempts, backoff) | Review | Implemented (no test forces a transient error) |
| Admin pause and revoke strictly ordered with scans | Exclusive guard-row locks | `VerificationIT.pauseOrderedWithScan`, `revokeOrderedWithScan` | Verified |

## p.14–16 REST API

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| All endpoints on p.14–15 | Controllers; `packages/api-client/openapi.json` | `OpenApiExportIT` and the integration suites | Verified |
| Status codes 400/401/403/404/409/422/429/503; business decisions are HTTP 200 | `GlobalExceptionHandler` | `ScanApiIT`, `AuthSecurityIT`, `AdminWorkflowIT` | Verified |
| No authority taken from the request body | DTOs accept only serviceId and qrToken | `ScanApiIT.noAuthorityFromBody` | Verified |
| If-Match/version gives 409; bulk writes carry a request ID; no role change by patch | Admin services | `AdminWorkflowIT.servicesCrud`, `bulkAssignment` | Verified |
| Error envelope `{code, message, correlationId, fields}` | `ErrorResponse`, `CorrelationIdFilter` | `client-test` "error envelope is preserved" | Verified |
| Decision dictionary and scanner behavior (p.16) | `mappers.ts` `toVerdict`, `VerdictView` | mobile-jest mapping tests | Verified |

## p.17 Import, reports, audit

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| CSV/XLSX import: preview, commit all-or-nothing, 10 MB / 10,000 rows, duplicates rejected, credentials only via a separate action | `student/import` | `AdminWorkflowIT.importWorkflow` | Verified |
| Reports count committed attempts with no double counting; stable cursor; bounded export; formula escaping | `ReportService` | `AdminWorkflowIT.reportsAndAudit`; load test reconciliation | Verified |
| Append-only audit with safe diff and correlation ID; no passwords or tokens | `AuditService`; DB grants | `AdminWorkflowIT.reportsAndAudit`; DELETE denied for the runtime role (dev stack check) | Verified |

## p.18 Controls

| Requirement | Where | Evidence | Status |
|---|---|---|---|
| Argon2id (calibratable), generic auth errors, rate limits by account and IP | `PasswordConfig`, `RateLimiter`, nginx `limit_req` | `AuthSecurityIT.genericFailures`; `RateLimiterTest` | Verified |
| MFA for admins before production | — | — | **Not done** (LLD: recommendation) |
| Fail closed; no cached approvals; no offline queue | App UNKNOWN state; no approval storage | mobile-jest; pwa-e2e SW test | Verified |
| Minimum student fields; scoped photos, no public URLs | `GET /scans/{id}/student-photo`, `/admin/students/{id}/photo` | `ScanApiIT` (photo scope); review | Verified |
| PWA caches only versioned public files; no-store elsewhere; client state cleared on logout | `sw.js`, nginx `Cache-Control`, `resetQr` and `queryClient.clear` | pwa-e2e SW test; mobile-jest logout and session-end tests | Verified |
| Redacted structured logs; no QR, password or token in logs | Logging config, `CorrelationIdFilter` | Review | Implemented |
| Retention, access reviews, incident response, privacy/legal review | — | — | **University decision** (out of engineering scope) |

## p.19 Test plan

| Case | Evidence | Status |
|---|---|---|
| T01–T09 | `VerificationIT`, `AdminWorkflowIT`, `ScheduleValidatorTest` | Verified |
| T10 import and reports | `AdminWorkflowIT.importWorkflow`, `reportsAndAudit` | Verified |
| T11 platform behavior | Chromium PWA: pwa-e2e (camera via fake stream). **Native Android/iOS and Safari not run** | Partial |
| T12 failure and privacy | mobile-jest offline/UNKNOWN/logout; `AuthSecurityIT.roleMatrix`; pwa-e2e storage check | Verified |
| Load: 100 scans/s for 5 min, p95 < 500 ms, 0 extra grants, no lost audit records | `infra/loadtest/scan-load.mjs`; `docs/reports/load-test-*.json` | Partial. 0 extra grants and exact reconciliation in every run. p95 met in runs A (101 ms) and D (451 ms, with 6 × 503). Runs B and C collapsed under overload. Local machine only (TEST-REPORT §4) |

## p.20 Delivery

| Requirement | Where | Status |
|---|---|---|
| Repository layout | Matches (`apps/admin`, `apps/mobile`, `backend`, `packages/api-client`, `infra`, `docs`) | Verified |
| Docker for API and admin; Expo web export behind Nginx; PostgreSQL backups | `infra/`; `docs/operations.md` | Images built and stack smoke-tested locally. Backup and restore documented; **restore not rehearsed** |
| Native signed builds via Expo Build | `apps/mobile/eas.json` | **Not run** (needs an Expo account and the university's decision) |
| Deployment gate: no real student data until tests, security review and sign-off | `docs/READINESS.md` | Open: needs university sign-off |
