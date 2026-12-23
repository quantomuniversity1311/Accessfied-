# Operations: configuration, build, deployment, backup

This covers a single-host deployment (LLD p.20): PostgreSQL, the API, the admin dashboard and an Nginx
edge serving the PWA, all in Docker Compose. Nothing in this repository has been deployed to production.

## 1. Environment variables

### Deployment (`infra/.env`, read by `infra/docker-compose.yml`)

Copy `.env.example` to `infra/.env` and replace every value. Never commit the real file.

| Variable | Required | Meaning |
|---|---|---|
| `POSTGRES_SUPERUSER_PASSWORD` | yes | PostgreSQL superuser. Used only by the init script that creates the two roles below |
| `QA_DB_OWNER_USER` / `QA_DB_OWNER_PASSWORD` | password yes | Owns the schema; Flyway migrates as this role |
| `QA_DB_USER` / `QA_DB_PASSWORD` | password yes | Least-privilege runtime role. It cannot UPDATE or DELETE audit events |
| `QA_DB_NAME` | no (`quantum_access`) | Database name |
| `QA_JWT_SECRET` | yes | HMAC key for access tokens, at least 32 bytes (`openssl rand -base64 48`). The API refuses to start with a shorter one |
| `QA_QR_SECRET` | yes | HMAC key every student's permanent QR code derives from, at least 32 bytes, different from the JWT key. Back it up and don't rotate it casually: a new key gives every student a new code |
| `QA_COOKIE_SECURE` | no (`true`) | Keep `true` behind HTTPS. Set `false` only for a plain-HTTP local trial |
| `QA_BOOTSTRAP_ADMIN_LOGIN` / `QA_BOOTSTRAP_ADMIN_PASSWORD` | first start | Creates the first administrator on an empty database, who must change the password at first login. Remove both after first start |
| `ADMIN_HOST` / `APP_HOST` | no | Host names Nginx routes to the admin dashboard and to the student/staff PWA |
| `HTTP_PORT` | no (`8088`) | Host port Nginx listens on |
| `QA_PROFILES` | no (`prod`) | Spring profiles. Never `dev` or `dev-seed` outside a developer machine |

### API tuning (optional; defaults in `backend/src/main/resources/application.yml`)

| Variable | Default | Meaning |
|---|---|---|
| `QA_ACCESS_TTL` | `10m` | Access token lifetime (LLD p.11) |
| `QA_REFRESH_TTL` | `7d` | Refresh token lifetime |
| `QA_QR_TTL` | `45s` | How often an open student app asks for its code again, to pick up a reset. The code itself does not expire |
| `QA_QR_CLEANUP_GRACE` | `10m` | How long hashes of old short-lived codes are kept before cleanup |
| `QA_JWT_ISSUER` / `QA_JWT_AUDIENCE` | `quantum-access` / `quantum-access-clients` | JWT `iss` and `aud` |
| `QA_ARGON2_MEMORY_KIB` / `QA_ARGON2_ITERATIONS` | `19456` / `2` | Argon2id cost. Calibrate on the production host (LLD p.18) |
| `QA_DB_POOL_SIZE` | `30` | Connection pool size |
| `QA_PHOTO_DIR` | `/var/lib/quantum-access/photos` in the image | Private photo directory (the `photos` volume) |
| `QA_API_DOCS` | `false` | Swagger UI and `/v3/api-docs`. Nginx returns 404 for these paths either way |

Service timings, limits and assignments are data that administrators enter in the dashboard. None
of them are configuration.

### Clients

| Variable | Where | Meaning |
|---|---|---|
| `QA_API_ORIGIN` | admin (`next.config.ts`) | Where the admin's server forwards `/api` when not behind Nginx (local development) |
| `EXPO_PUBLIC_API_URL` | mobile build | API origin baked into the app. Empty for the PWA (same origin behind Nginx). Native builds use the HTTPS API host (`apps/mobile/eas.json`) |

## 2. Build and run

```bash
# Production-like stack (from the repository root)
cp .env.example infra/.env   # then edit every value
docker compose --env-file infra/.env -f infra/docker-compose.yml up -d --build
```

| Image | Dockerfile | Contents |
|---|---|---|
| api | `infra/docker/api.Dockerfile` | Maven build on JDK 21, then a JRE 21 runtime as a non-root user, with a readiness healthcheck |
| admin | `infra/docker/admin.Dockerfile` | Next.js standalone server |
| web | `infra/docker/web.Dockerfile` | Expo web export (PWA) served by Nginx, which also proxies `/api` and the admin host |

TLS terminates in front of Nginx: the university's load balancer, or a certificate added to
`infra/nginx`. The PWA camera needs HTTPS, and `QA_COOKIE_SECURE=true` requires it.

### Developer stack

```bash
docker compose -f infra/docker-compose.dev.yml up -d --build   # API on 127.0.0.1:8080, fictional seed data
cd apps/admin  && QA_API_ORIGIN=http://127.0.0.1:8080 npm run dev
cd apps/mobile && npm run web                                   # or: npx expo start
```

Dev seed accounts are fictional, are created only with the `dev-seed` profile, and their passwords
are constants in `backend/.../dev/DevSeed.java`. They must never exist on a shared or production host.

| Login | Role | Password |
|---|---|---|
| `admin` | Admin | `admin12345` |
| `QU24-0187` (and the other `QU2x-` students) | Student | `student123` |
| `QS-0412`, `QS-0388` | Staff | `staff1234` |

### Native apps (Expo Build)

```bash
cd apps/mobile
npx eas build --profile preview --platform android   # internal APK
npx eas build --profile production --platform all    # store builds
```

This needs an Expo account and the university's store accounts. Set the real API host in `eas.json`
first: the current values are placeholders (`*.example.edu`). These builds have **not** been run.

## 3. Checks before release

```bash
backend/scripts/mvn-docker.sh verify                     # backend unit and integration tests (Docker)
cd packages/api-client && npm test
cd apps/admin  && npx tsc --noEmit && npx playwright test   # needs the dev stack and admin running
cd apps/mobile && npm run check && npm run export:web
npx playwright test -c apps/mobile/playwright.config.ts   # needs the dev stack and `npm run serve:web`
node infra/loadtest/scan-load.mjs --admin-password … --staff-password … --wait-for-open 30
# Better: run the generator next to the API, avoiding Docker Desktop's port forwarding:
docker run --rm --network quantum-access-dev_default -v "$PWD/infra/loadtest:/lt:ro" -v "$PWD/docs/reports:/out" \
  node:24-alpine node /lt/scan-load.mjs --base http://api:8080 --allow-remote --out /out/load-test.json …
```

The load test writes fictional `LT-` students. Run it only against a disposable stack: it refuses any
host other than localhost unless `--allow-remote` is given.

## 4. Backup and restore

Two things hold state: the `db-data` volume (PostgreSQL) and the `photos` volume. Back up both
together.

```bash
# Backup (consistent logical dump plus photos)
ts=$(date -u +%Y%m%dT%H%M%SZ)
docker compose --env-file infra/.env -f infra/docker-compose.yml exec -T db \
  pg_dump -U postgres -d quantum_access -Fc > backup-$ts.dump
docker run --rm -v quantum-access_photos:/p:ro -v "$PWD":/out alpine \
  tar czf /out/photos-$ts.tgz -C /p .

# Restore into an empty stack (stop the API first)
docker compose --env-file infra/.env -f infra/docker-compose.yml stop api
docker compose --env-file infra/.env -f infra/docker-compose.yml exec -T db \
  pg_restore -U postgres -d quantum_access --clean --if-exists --no-owner --role=qa_owner < backup-$ts.dump
docker run --rm -v quantum-access_photos:/p -v "$PWD":/in alpine sh -c 'cd /p && tar xzf /in/photos-'$ts'.tgz'
docker compose --env-file infra/.env -f infra/docker-compose.yml start api
```

- Backups contain personal data, so encrypt them and restrict access (LLD p.18).
- Retention is a university decision.
- The restore procedure is written but **has not been rehearsed**. Rehearse it on a staging host before launch (LLD p.20, "tested restore").

## 5. Running it

- **Health:** the API container's healthcheck calls `/actuator/health/readiness`. Nginx returns 404 for `/actuator` from outside.
- **Logs:** plain text on stdout, each line prefixed with the request's correlation ID (`X-Correlation-Id`, also returned in error bodies). The code never logs passwords, QR tokens or refresh tokens (checked by searching every log call). Ship stdout to the university's log system.
- **Scheduled jobs (API):**
  - expired QR hash cleanup, every minute;
  - service-day materialization, 00:05 IST, 14 days ahead;
  - refresh-session cleanup, 03:17 IST.
- **Outage:** the app never treats a failed request as approval. Staff see amber "unknown" and fall back to the campus's manual procedure (LLD p.18). There is no override.
- **Revocation:** from the student's page, reset the QR code (the old code stops at once, copies included, and the student gets a new permanent one) or deactivate the account (also ends every session).
