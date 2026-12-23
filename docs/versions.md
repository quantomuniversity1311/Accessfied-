# Versions

Taken from the manifests and lockfiles in this repository on 2026-12-22, not from memory. Exact resolved
versions for every package are in each `package-lock.json`. Backend versions are in `backend/pom.xml`,
mostly managed by the Spring Boot parent.

## Runtime and base images

| Component | Version | Where |
|---|---|---|
| Java | 21 (Eclipse Temurin) | `backend/pom.xml`, `infra/docker/api.Dockerfile` (`eclipse-temurin:21-jre`) |
| Maven (build only) | 3.9 | `maven:3.9-eclipse-temurin-21` |
| PostgreSQL | 18 (alpine) | `infra/docker-compose*.yml`; tests use `postgres:18` |
| Node.js | 24 (alpine images); 24.19.0 used locally | `infra/docker/admin.Dockerfile`, `web.Dockerfile` |
| Nginx | 1.29 (alpine) | `infra/docker/web.Dockerfile` |

## Backend

| Library | Version |
|---|---|
| Spring Boot (parent; Spring Framework 7, Spring Security 7, Jackson 3) | 4.2.1 |
| springdoc-openapi | 3.3.0 |
| Bouncy Castle (Argon2id) | 1.87 |
| Apache POI (XLSX import/export) | 6.0.1 |
| Apache Commons CSV | 1.14.1 |
| Flyway, PostgreSQL JDBC, JUnit 5, Mockito, Testcontainers | managed by Spring Boot 4.2.1 |

## Shared API client (`packages/api-client`)

| Library | Version |
|---|---|
| openapi-fetch | 0.17.0 |
| openapi-typescript (dev) | 7.13.0 |
| TypeScript (dev) | 5.9.3 |

## Admin (`apps/admin`)

| Library | Version |
|---|---|
| Next.js | 16.5.3 |
| React / React DOM | 19.3.1 |
| TanStack Query | 5.108.9 |
| Tailwind CSS | 4.3.5 |
| radix-ui | 1.9.1 |
| lucide-react | 1.95.0 |
| sonner | 2.0.8 |
| Red Hat Display / Text (self-hosted via @fontsource-variable) | 5.3.1 |
| Playwright (dev) | 1.66.1 |
| TypeScript (dev) | 5.9.3 |

## Student and staff app (`apps/mobile`)

| Library | Resolved version |
|---|---|
| Expo SDK | 58.1.4 |
| React Native | 0.88.2 |
| React / React DOM | 19.3.0 |
| expo-router | 58.1.1 |
| expo-camera | 58.0.15 |
| expo-secure-store | 58.0.4 |
| expo-crypto | 58.0.9 |
| react-native-web | 0.21.x |
| react-native-reanimated | 4.7.1 |
| TanStack Query | 5.108.9 |
| zustand | 5.1.0 |
| openapi-fetch | 0.17.0 |
| barcode-detector (web polyfill) / zxing-wasm | 3.2.6 / 3.1.9 |
| qrcode-generator | 2.0.4 |
| lucide-react-native | 1.94.0 |
| Jest / jest-expo | 30.5.2 / 58.0.x |
| @testing-library/react-native | 14.1.1 |
| ESLint / eslint-config-expo | 9.39.5 / 58.0.x |
| TypeScript | 6.0.3 |

The mobile `package.json` keeps the `~`/`^` ranges from the original prototype; `package-lock.json`
pins the exact versions, and the web image installs with `npm ci`.
