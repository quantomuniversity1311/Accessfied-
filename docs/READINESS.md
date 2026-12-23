# Production readiness checklist

The LLD's deployment gate (p.20): *"No real student data or service access until authentication,
concurrency, permission and failure tests pass; security review and university sign-off are
complete."*

Legend: ✅ done and evidenced · ⚠️ partly done · ❌ not done · 🏛 university decision or action.

**Status on 2026-12-22: NOT ready for production.** The engineering gates below are mostly met on a
developer machine. The open items are native-device testing, MFA, hosting and TLS, a rehearsed restore,
an independent security review and university sign-off.

## Engineering gates

| Gate | Status | Evidence |
|---|---|---|
| Authentication tests pass | ✅ | `AuthSecurityIT` (8), client tests (9), admin-e2e and pwa-e2e login tests (TEST-REPORT) |
| Concurrency tests pass (20 → 1 grant; limit 2; same key) | ✅ | `VerificationIT` T06/T07 |
| Permission tests pass (role matrix, IDOR, forbidden staff, scoped photos) | ✅ | `AuthSecurityIT.roleMatrix`, `noIdor`; `ScanApiIT` |
| Failure tests pass (offline/5xx → unknown, rollback, no cached approval, logout clears state) | ✅ | mobile-jest, client tests, `VerificationIT.rollback…`, pwa-e2e |
| Load: 100 scans/s for 5 min, p95 < 500 ms, 0 extra grants, no lost records | ⚠️ | Locally: integrity held in every run; latency met in 2 of 4 runs; 2 runs collapsed under overload (TEST-REPORT §4). Repeat on staging hardware, and decide on load shedding |
| Native Android/iOS and Safari behavior (T11) | ❌ | Not run. Build with `eas build`, then test on the supported devices |
| Printed and on-screen codes with real cameras | ❌ | Not run |
| Self security review | ✅ | `SECURITY.md` |
| Independent security review / penetration test | ❌ 🏛 | Required by the deployment gate |
| Admin MFA | ❌ 🏛 | Recommended by the LLD before production; choose a method |

## Deployment and operations

| Item | Status | Notes |
|---|---|---|
| Container images build (api, admin, web) | ✅ | Built and the stack smoke-tested locally (TEST-REPORT §5) |
| Secrets come from the environment, nothing hardcoded | ✅ | `.env.example`; base config has no credential defaults; JWT secret length enforced at startup |
| HTTPS / TLS in front of Nginx | ❌ 🏛 | Needs the university's domain and certificates |
| Separate admin and app hosts | ✅ | `ADMIN_HOST`, `APP_HOST` server blocks |
| Restricted DB network | ✅ | Compose `backend` network is `internal`; the DB has no published port |
| Least-privilege DB roles; append-only audit | ✅ | Owner role migrates; runtime role can't change audit rows |
| Secrets manager | ❌ 🏛 | LLD p.20; `.env` is acceptable only for trials |
| Monitoring and alerting (health, error rate, abnormal scan patterns) | ❌ 🏛 | Readiness endpoint and correlation-ID logs exist; nothing collects them yet |
| Backups | ⚠️ | Procedure in `operations.md` §4; nothing scheduled |
| Tested restore | ❌ | Rehearse on staging |
| Argon2id calibrated on production hardware | ❌ | Tune `QA_ARGON2_MEMORY_KIB` / `QA_ARGON2_ITERATIONS` (aim for roughly 0.5 s or under per login under expected load) |
| Bootstrap admin removed after first start | 🏛 | Remove `QA_BOOTSTRAP_ADMIN_*` from the environment once the real admin exists |
| `dev`/`dev-seed` profiles never enabled | ✅ | Production defaults to `prod`; the seed only runs under `dev-seed` |
| Native signed builds and store distribution | ❌ 🏛 | `eas.json` ready with placeholder hosts; needs Expo and store accounts |

## University decisions (LLD p.20 "Decisions / acceptance before release")

| Decision | Status |
|---|---|
| Official brand assets and domains | 🏛 The app uses the mockup's navy/magenta and Red Hat fonts; confirm |
| Initial service catalog and timings | 🏛 Entered by admins in the dashboard; nothing is hardcoded |
| Onboarding and account recovery | 🏛 Current: admin-issued temporary password plus forced change (D2) |
| Whether a student photo is mandatory | 🏛 Currently optional |
| Supported devices and browsers | 🏛 Drives the T11 test matrix |
| Retention periods (scans, audit, QR hashes, backups) | 🏛 |
| Production hosting, peak load and recovery targets (RPO/RTO) | 🏛 |
| Privacy/legal assessment, access reviews, incident response | 🏛 |
| Store distribution policy | 🏛 |
| Sign-off | 🏛 |
