# Test report

Everything below was run on 2026-12-22 on one developer machine:
- Windows 10, Node 24.19.0, Docker Desktop with a VM of 4 CPUs and 3.8 GB RAM;
- the backend built and tested inside Docker.

Results are reported as measured, failures included.

**Not run at all:**
- native Android or iOS builds or devices;
- Safari, Firefox or real phone browsers;
- printed QR codes;
- a restore rehearsal;
- an independent security test.

See `LIMITATIONS.md`.

## 1. Summary

| Suite | Result | Raw output |
|---|---|---|
| Backend unit and integration tests (JUnit 5, Mockito, Testcontainers PostgreSQL 18) | **51 / 51 passed** (3 min 36 s) | `docs/reports/backend-test-run.log` |
| Shared API client (`node --test`) | **9 / 9 passed** | `packages/api-client/test` |
| Mobile: typecheck (app and e2e), ESLint `--max-warnings 0`, Jest | **clean; 30 / 30 passed** | `npm run check` in `apps/mobile` |
| Admin: `tsc`, production build, Playwright (Chromium) | **clean; 6 / 6 passed** | `docs/reports/admin-e2e.json`, `docs/screenshots/admin/` |
| PWA: Expo web export, Playwright (Chromium, Pixel 7 profile) | **4 / 4 passed** | `docs/reports/pwa-e2e.json`, `docs/screenshots/pwa/` |
| Production stack smoke test (built images through Nginx) | passed (§5) | this document |
| Load test, 100 scans/s for 5 min | mixed: see §4 | `docs/reports/load-test-*.json` |

## 2. Backend (`backend/scripts/mvn-docker.sh verify`)

51 tests in 9 classes, against a real PostgreSQL 18 started by Testcontainers, with Flyway
migrations and a controllable clock.

| Class | Tests | Covers (LLD test case) |
|---|---|---|
| `VerificationIT` | 15 | T01–T09: first and repeat scans, next session and next day, inclusive/exclusive bounds, overnight and IST rollover, SESSION/DAILY/UNLIMITED, **20 concurrent requests → exactly 1 grant (used_count = 1)**, limit 2 → exactly 2, idempotent replay and 409, concurrent same key, invalid/expired/revoked QR without identity, business denials, forbidden staff, rollback atomicity, pause and revoke ordered with scans |
| `AdminWorkflowIT` | 6 | Services CRUD with If-Match, schedule lifecycle (T09), students, import (T10), reports, export escaping, append-only audit, bulk assignment |
| `AuthSecurityIT` | 8 | Native and browser login, cookie flags and CSRF, generic 401, refresh rotation and reuse, forced password change, role matrix (T12), deactivation, IDOR |
| `ScanApiIT` | 6 | Scan contract and replay label, Idempotency-Key rules, no authority from the body, forbidden staff get no data, student read models, **scoped student photos** |
| `ScheduleValidatorTest` | 9 | Overlap rules including midnight carry-over and revision boundaries |
| `QrTokenFormatTest` | 3 | `QA1:` + 32 bytes; no personal data; temporary password policy |
| `DatabaseUnavailableFilterTest` | 2 | Database outage during authentication answers 503, not 500 or 401 |
| `RateLimiterTest`, `OpenApiExportIT` | 1 + 1 | Sliding window; OpenAPI export |

## 3. Clients

**Mobile Jest (30)**
- They render the real screens and router against an in-process fake server.
- Login by role: student, staff, and administrators turned away.
- One generic credentials error; the forced password change.
- The QR loop: a live code, nothing shown offline, dropped at once on logout, nothing to retry when the server refuses.
- The scanner state machine:
  - codes ignored while a request is in flight;
  - UNKNOWN retries with the same request ID, code and service;
  - no retry once decided;
  - a new request ID per scan;
  - network and server failures become "unknown", never granted.
- Session expiry returns to login with no code left; campus time; mapping rules; password rules.

**Admin Playwright (6)**, run against the production build and the dev API:
- generic login error;
- no credentials in web storage, with HttpOnly cookies;
- student accounts turned away;
- every screen loads;
- schedule overlap blocked;
- the temporary password shown once, with leading zeros kept.

**PWA Playwright (4)**, run against the exported PWA through `serve:web`, which uses the production headers:
- generic error for a wrong password and for an unknown ID;
- the student home, a live QR code, and HttpOnly `SameSite=Strict` cookies with nothing in storage;
- the service worker never caches `/api` or HTML;
- **a staff scan read through the browser camera**:
  - Chromium's fake camera streams a video of a real code issued by the API;
  - this Chromium has no native `BarcodeDetector`, so the self-hosted ZXing WebAssembly fallback decoded it;
  - result: a committed decision naming the student, then Scan next.

## 4. Load test (LLD p.19: 100 scans/s for 5 min; p95 < 500 ms; 0 extra grants; no lost records)

Tool: `infra/loadtest/scan-load.mjs`.
- **Arrivals:** open-loop, at a fixed rate whatever the response times. Latency is measured from each scan's *scheduled* start.
- **Data:** 200 fictional students (`LT-0001…`) with their own sessions refresh codes every 30 s, as the app does. Four staff sessions scan with a new Idempotency-Key each time, alternating between two services.
- **Login rush:** at 60 s, all 200 students log in at once while scanning continues.
- **No extra grants:** no student-window may receive more grants than its limit.
- **No lost records:** the server's committed granted and denied counts (admin reports) must rise by exactly the decisions the client received.

| Run | Generator | Services | Scans | p50 / p95 / p99 (ms) | Errors | Extra grants | Records reconcile | Login rush (200) |
|---|---|---|---|---|---|---|---|---|
| **A** 11:45 UTC | Windows host → published port | Hostel (unlimited) + Mess (1/session) | 30,000 | 26 / **101** / 339 | **0** | 0 † | **exact** | 143 OK, 57 "busy" 503 |
| **B** 11:56 UTC | Windows host → published port | Transport (1/session) + Parking (4/day) | 30,000 | 240 / **29,723** / 47,546 | **13,470** (refused connections, socket errors, 1,938 × 500, 154 × 503) | **0 across 400 limited windows** (exactly 200 + 800 grants) | **exact** | 200 refused |
| **C** 12:19 UTC | as B, after the 503 fix | as B | 30,000 | 28 / **16,780** / 54,331 | **13,578** (refused connections, socket errors, 903 × 503) | 0 ‡ | **exact** | 10 OK, 85 × 503, 105 refused |
| **D** 12:36 UTC | container on the Docker network → `api:8080` | as B | 30,000 | 21 / **451** / 1,117 | **6 × 503** (0.02 %) | 0 ‡ | **exact** | 79 OK, 121 "busy" 503 |

† In A, every test student had already used that Mess session in an earlier aborted run, so all
15,000 Mess scans were correct LIMIT_REACHED denials. No new grants could happen, so A doesn't test
first-grant contention.

‡ In C and D the students had used their Transport and Parking allowance in run B, so every scan was a
correct LIMIT_REACHED denial. Run B is the one that checks contention: 200 Transport grants (1 per
student) and 800 Parking grants (4 per student), exactly the limits, under full load. The backend
suite's 20-way race test covers the same invariant deterministically.

### What this shows, and what it doesn't

- **Correctness held in every run, including the failing ones:**
  - never more grants than the limit;
  - every committed decision was counted by the server exactly as the client saw it;
  - no request was ever turned into a grant by a failure.
  - Failures surfaced as errors, which the app shows as amber "unknown".
- **Run D meets the latency target, marginally:** p95 451 ms against 500, with 6 transient 503s, during a 200-login burst on a 4-CPU VM that also ran the generator.
- **Run A meets every target** (with the † caveat).
- **Runs B and C collapsed.** Once latency rose, open-loop arrivals kept coming. Hundreds of requests piled up, the API's 30-connection pool ran out (`HikariPool … active=30, waiting=425` in the API log), and Tomcat's queue overflowed (refused connections).
  - The same config with the generator inside the Docker network (D) did not collapse, and connection-level errors also appeared with *no* load ("other side closed" during setup). That points to Docker Desktop's Windows port forwarding as a large contributor.
  - The cause is **not fully isolated**: the pool exhaustion in B was real.
  - The API has no load shedding. Under sustained overload it queues instead of failing fast.
- **The numbers are from a shared developer machine** and say nothing definitive about production. Repeat run D's setup on staging hardware before launch (READINESS).

### Defects the load test found (fixed)

1. **A login burst took the whole API down.** Argon2id ran inside the login transaction, so 200 simultaneous logins held all 30 pooled connections, and *scans failed with 503*.
   - Fix: password checks and hashing now run outside transactions.
   - `PasswordHashing` caps concurrent hashes at half the CPUs.
   - Extra logins queue for up to 10 s, then get a "busy, try again" 503.
   - Measured after the fix: scans kept flowing during the burst (A, D). The trade-off is that a 200-login spike on 4 CPUs turns 28–60 % of those logins away with "try again" (A: 57/200, D: 121/200).
2. **When the pool was exhausted, authentication answered 500.** The per-request account check runs inside the security filter chain, outside the error mapping.
   - Now 503 `UNAVAILABLE`, never 500 and never 401, which would log users out (`DatabaseUnavailableFilter`, unit-tested).

## 5. Production stack smoke test

| Check | Result |
|---|---|
| Built images | `infra/docker-compose.yml` with throwaway secrets, project `qa-prodtest`, port 8099 |
| Containers | db healthy, api healthy (new `/dev/tcp` readiness check), admin and web up |
| App host | `/`, `/login` → 200 HTML; `/manifest.json`, `/sw.js` → 200; `zxing_reader-3.1.9.wasm` → 200 `application/wasm`, immutable cache |
| Admin host | `/` → 307 `/dashboard`; `/login` → 200 |
| Internal routes | `/actuator/health`, `/v3/api-docs`, `/swagger-ui/…` → **404** on both hosts |
| Headers (app) | CSP `script-src 'self' 'wasm-unsafe-eval'` with no inline script; XFO DENY; `Referrer-Policy: no-referrer`; camera allowed only on this host; HTML `no-store`; API `no-store` |
| Bootstrap admin | logs in with role ADMIN and `mustChangePassword: true` |
| Dev seed absent | the dev student login → 401 |

The stack was then removed (`down -v`) and its secrets file deleted. The first image build failed on
an `npm ci` network timeout; `compose up` rebuilt it successfully.

## 6. Fixed during testing (summary)

- **Load test:** the login-burst outage, and the 500-instead-of-503 under pool exhaustion (§4).
- **Security review:** a default DB password in the base config, dev passwords in the log, and an overclaiming screenshot message (`SECURITY.md` §2).
- **Earlier:** a CSRF bypass, a refresh-reuse rollback, and a stale-401 logout (`SECURITY.md` §2).
- **Admin E2E:** one test assumed a fixed first page of students; it now searches.
- **Build:**
  - a OneDrive-locked `.next` folder (deleted and rebuilt);
  - the admin E2E build needs `QA_API_ORIGIN` set at build time (documented);
  - the web Dockerfile installed before copying the shared client (fixed).
