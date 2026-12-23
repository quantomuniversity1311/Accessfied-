# Quantum Access

QR-based access to Quantum University services. Each student has one permanent QR code, which only an administrator can reset. Staff scan it
for a service, and the server decides, atomically and exactly once, whether to grant access. Built
to the *Quantum Access Low-Level Design v1.0* (`docs/spec/`).

> Not deployed anywhere, and **not yet production-ready**: see `docs/READINESS.md`. No real student
> data has been used. All development and test data is fictional.

| Path | What |
|---|---|
| `backend/` | Java 21, Spring Boot 4.2, PostgreSQL 18, Flyway. Modules: auth, student, staff, catalog, schedule, qr, scan, report, audit |
| `apps/admin/` | Admin dashboard: Next.js 16, TypeScript, Tailwind 4, shadcn-style components, TanStack Query |
| `apps/mobile/` | Student and staff app for Android, iOS and the web (PWA): Expo 58, Expo Router, TanStack Query |
| `packages/api-client/` | Typed API client generated from the backend's OpenAPI document |
| `infra/` | Dockerfiles, Compose (production and development), Nginx, Postgres roles, load test |
| `docs/` | Specs, traceability, test report, security, operations, readiness, limitations |

## Quick start (fictional data)

```bash
docker compose -f infra/docker-compose.dev.yml up -d --build                   # API on 127.0.0.1:8080
cd apps/admin  && npm install && QA_API_ORIGIN=http://127.0.0.1:8080 npm run dev   # http://localhost:3000
cd apps/mobile && npm install && npm run export:web && npm run serve:web           # http://localhost:8081
```

Development logins are in `docs/operations.md`. The backend tests run in Docker, so no local JDK is
needed: `backend/scripts/mvn-docker.sh verify`.

## Documents

- `docs/traceability.md`: every LLD requirement mapped to code and evidence
- `docs/TEST-REPORT.md`: what was run, and the measured results
- `docs/SECURITY.md`: controls, fixes and residual risks
- `docs/operations.md`: configuration, build, deployment, backup and restore
- `docs/READINESS.md`: the production checklist and the decisions the university must make
- `docs/LIMITATIONS.md`: what is untested or not built
- `docs/versions.md`: pinned versions
- `docs/PROGRESS.md`: the current state
