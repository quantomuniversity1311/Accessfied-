# Known limitations

These are stated plainly so that nobody mistakes this build for something it isn't.

## Not tested

- **No native-device testing has been performed.** The Android and iOS apps have not been built
  (`eas build` was not run) or installed on any phone. Native camera scanning, torch, haptics,
  brightness, secure storage and background/foreground behavior on devices are **unverified** (LLD
  test case T11). The same React Native code is covered by Jest component tests, and the web build
  by Playwright, but that does not substitute for devices.
- **Browsers:** the PWA was tested only in Playwright's Chromium with a phone viewport (Pixel 7
  profile) and a simulated camera (a fake video stream showing a real QR code). Safari (macOS/iOS),
  Firefox and real phone browsers are **unverified**. The test Chromium (Windows) has no native
  `BarcodeDetector` (checked: `'BarcodeDetector' in globalThis` is false), so the camera test ran
  through the self-hosted ZXing WebAssembly decoder, which is the same fallback Safari would use. The
  native `BarcodeDetector` path (Chrome on Android and macOS) has not been exercised.
- **Printed codes and real camera optics** (glare, focus, distance) were not tested (LLD p.19).
- **The load test ran on one developer machine.** PostgreSQL and the API ran in a Docker VM (4 CPUs,
  3.8 GB RAM, plus two idle unrelated containers), and the load generator ran on the same Windows
  host. Its numbers are local results, not a
  production capacity figure. See `TEST-REPORT.md` §4.
- **Load results are mixed.** Correctness held in every run (no extra grants, exact record
  reconciliation). Latency met the target in two of four 5-minute runs. Two runs collapsed once
  latency rose: the 30-connection pool ran out and connections were refused. The Windows port
  forwarding of Docker Desktop contributed, but the cause is not fully isolated, and the API has no
  load shedding (it queues instead of failing fast under sustained overload).
- **Login rush:** password hashing is capped to protect scanning, so 200 simultaneous logins on
  4 CPUs turned 57–121 of them away with "busy, try again".
- **Backup and restore** are documented (`operations.md` §4) but the restore has not been rehearsed.
- **The admin E2E suite** covers six main journeys; not every admin form and dialog has an
  automated test (see `traceability.md`, p.5 rows).

## Decided defaults (D1–D8, agreed before the build)

- D2: no email "forgot password". Users are told to contact the administration office, and an
  administrator resets the password, which forces a change at next login.
- D3: no notifications.
- D4: offline shows a banner. Data is kept in memory only; nothing is persisted on the device or in
  the browser.
- D5: an expired code shows red with no identity.
- D6: the prototype's demo controls were removed entirely.
- D7: login ID = student or staff ID, lower-cased. Photos live on a private volume.

## Not built

- **MFA for administrators**: recommended by the LLD before production; needs a university decision.
- **Exception calendars** (holidays, one-off closures) are not in the MVP per the LLD. Only the
  emergency service pause exists.
- **Offline approvals or overrides**: excluded by the LLD.
- **Object storage for photos**: optional in the LLD; a private Docker volume is used.
- **TLS certificates**: terminate HTTPS in front of the Nginx container.

## Technical notes

- The mobile `package.json` keeps `~`/`^` ranges inherited from the prototype; `package-lock.json`
  pins exact versions and the image build uses `npm ci`.
- `npm audit` reports 40 advisories in the mobile dependency tree, all in build or test tooling or
  in parsers that only see the app's own data (details in `SECURITY.md` §3). Admin and the shared
  client report 0.
- The admin dashboard's CSP has to allow inline scripts (Next.js). The PWA's CSP does not.
- Admin-side account creation (single create, CSV/XLSX import commit, bootstrap) still hashes
  passwords inside its transaction. Each holds one connection, so it can't starve scans the way the
  login burst did, but a 10,000-row import that creates many new students will run for minutes.
  Large imports have not been timed.
- Rate limits are in memory per API instance (fine for the single-host design; they would need a
  shared store if the API were ever replicated, which the LLD doesn't call for).
- The `eas.json` API hosts are placeholders (`*.example.edu`) until the university confirms domains.
- The result screen is part of the scanner screen (`staff/(tabs)/scan.tsx`) rather than a separate
  `(staff)/result` route. The behavior matches LLD p.6; only the routing differs.
