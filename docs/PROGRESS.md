# Quantum Access: progress (2026-12-22)

## Done and verified (details and evidence in TEST-REPORT.md)

- **Backend** (Spring Boot 4.2.1, Java 21, PostgreSQL 18, Flyway): **51/51 tests pass** on real
  PostgreSQL via Testcontainers (`docs/reports/backend-test-run.log`). Covers T01–T10 and T12 on the
  server: concurrency (20 → 1 grant; limit 2), idempotency replay and 409, rollback atomicity,
  pause/revoke ordering, auth/CSRF/cookies, refresh rotation and reuse revocation, the role matrix,
  scoped student photos, import, reports and export escaping, append-only audit, 503 during auth outages.
- **packages/api-client**: typed OpenAPI client, regenerated from the current backend; 9/9 tests pass.
- **apps/admin** (Next.js 16): all LLD p.5 routes. `tsc` clean, production build OK, **Playwright
  6/6 pass** against the production build and the dev API.
- **apps/mobile** (Expo 58): mocks replaced by the real API. Server-issued QR codes with a shared
  refresh loop; the scanner state machine (LLD p.6) with an amber UNKNOWN that retries with the same
  Idempotency-Key; forced password change; secure native token storage and cookie + CSRF on web; PWA
  (manifest, static-only service worker, strict CSP, self-hosted QR decoder). Typecheck and lint
  clean, **Jest 30/30**, **PWA Playwright 4/4** (including a real camera-stream scan in Chromium).
- **infra**: production images (api, admin, web) built, and the stack smoke-tested locally through
  Nginx (hosts, headers, CSP, blocked internal routes, bootstrap admin, no dev seed). Dockerfile
  fixes: web build layout, healthcheck.
- **Load test** (`infra/loadtest/scan-load.mjs`, 100 scans/s for 5 min, plus a 200-login rush):
  - every run: 0 extra grants (400 limited windows checked under load) and exact record reconciliation;
  - p95 101 ms (run A) and 451 ms (run D, generator inside Docker);
  - two runs through Docker Desktop's Windows port forwarding collapsed under overload;
  - two defects found and fixed: the login burst starving the DB pool, and 500 instead of 503;
  - details in TEST-REPORT §4.
- **Docs**: traceability, test report, security review, operations (env, deploy, backup), readiness
  checklist, limitations, versions.

## Not done (see LIMITATIONS.md and READINESS.md)

- Load shedding under sustained overload, and a staging-hardware load run.

- **No native-device testing has been performed**; no `eas build` was run.
- Safari, Firefox, real phone browsers, printed codes: untested.
- Admin MFA, TLS, secrets manager, monitoring, rehearsed restore, independent security review,
  university decisions and sign-off.
