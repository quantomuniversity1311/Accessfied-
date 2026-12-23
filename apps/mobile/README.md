# Quantum Access: student and staff app

One Expo app with two sides, for Android, iOS and the web (PWA). Students show a short-lived QR code
to use university services. Staff scan it and see the server's committed decision: green, red, or
amber for "unknown, retry".

The server decides everything: the role, the code, the session and the outcome. The app never
grants anything on its own, and a network error is never shown as approval (LLD p.6).

Built with Expo SDK 58, React Native 0.88, TypeScript, Expo Router, TanStack Query and Zustand. It
talks to the API through the shared, OpenAPI-generated client in `packages/api-client`.

## Run it

You need Node 22.13 or newer and the API running. The simplest way is the dev stack, with fictional
data, from the repository root:

```bash
docker compose -f infra/docker-compose.dev.yml up -d --build   # API on http://127.0.0.1:8080
cd apps/mobile && npm install
```

| Target | Command | API address |
|---|---|---|
| Browser | `npm run export:web && npm run serve:web` → http://localhost:8081 | Same origin: `serve:web` proxies `/api` and sends the production headers. The web app signs in with same-site cookies, so it must share an origin with the API; Metro's `npm run web` doesn't proxy `/api` |
| Phone or simulator | `npx expo start` | `EXPO_PUBLIC_API_URL=http://<your-computer's-LAN-IP>:8080` |

The development logins (fictional, dev stack only) are listed in `docs/operations.md`.

## Check the code

```bash
npm run check        # typecheck (app and e2e), lint, Jest
npm run e2e          # Playwright PWA tests; needs the dev stack and `npm run serve:web`
```

- **Jest** (`__tests__/`) runs the real screens against a fake server. It covers login for each
  role, the forced password change, the QR loop (offline, logout), the scanner state machine
  (in-flight blocking, UNKNOWN, retry with the same request ID) and session expiry.
- **Playwright** (`e2e/`) drives the exported PWA in Chromium against the real API, including a scan
  read through the browser camera from a simulated video stream.

## Where things are

```
src/
  app/          Routes: (auth), student and staff are separate guarded groups; password = forced change
  api/          API client and token storage, TanStack Query hooks, mappers, the shared QR loop, server clock
  components/   ui (design system), services, scans, student, staff, account, navigation
  hooks/        Scanner state machine, QR view, counter, clock, scan photo, feedback, brightness
  store/        Zustand: auth session, preferences, toasts (nothing sensitive is persisted)
  platform/     QR decoder setup: the web build self-hosts the ZXing WASM fallback
  theme/        Colours, type, spacing, light and dark
  utils/        Campus time (Asia/Kolkata), password rules, request IDs
public/         PWA manifest, icons, service worker (static files only), HTML template
scripts/        copy-zxing (decoder WASM into public/), serve-web (local production-like server)
e2e/            Playwright PWA tests
__tests__/      Jest tests and the fake server
```

## How credentials and codes are kept

- **Native:** tokens live in the OS secure store (`expo-secure-store`, this device only, while unlocked).
- **Web:** the server sets `HttpOnly; Secure; SameSite=Strict` cookies, and the app sends the CSRF
  token. Nothing goes in localStorage or sessionStorage.
- **QR code:** kept in memory only. It refreshes about 10 s before it expires, only while the app is
  in the foreground, and is dropped on logout or when the session ends.
- **Service worker:** caches only content-hashed static files. It never caches API answers, photos
  or the HTML page.

## Native builds

`eas.json` defines `development`, `preview` and `production` profiles. Set the real API host in it
first: the current hosts are placeholders. Then run `npx eas build`. **These builds have not been run
or tested on devices.** See `docs/LIMITATIONS.md`.

The university name is set in type beside the app's own symbol. To use the official logo, see
`src/components/ui/Brand.tsx`.
