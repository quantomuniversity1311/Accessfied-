import { defineConfig, devices } from '@playwright/test';

/**
 * PWA end-to-end tests against a running stack: the API with fictional dev-seed data
 * (infra/docker-compose.dev.yml) and the exported web app served by `npm run serve:web`.
 * Run from the repository root: npx playwright test -c apps/mobile/playwright.config.ts
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [['list'], ['json', { outputFile: '../../docs/reports/pwa-e2e.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8081',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'mobile-chromium', use: { ...devices['Pixel 7'] } }],
});
