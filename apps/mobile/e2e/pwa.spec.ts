import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, devices, expect, request as apiRequest, test } from '@playwright/test';
import { issueCode, logIn, STAFF, STUDENT, writeQrVideo } from './support';

const shots = join(__dirname, '..', '..', '..', 'docs', 'screenshots', 'pwa');
mkdirSync(shots, { recursive: true });
const shot = (name: string) => ({ path: join(shots, `${name}.png`) });

test('a wrong password gets the same answer as an unknown ID', async ({ page }) => {
  await logIn(page, STUDENT.id, 'not-the-password1');
  await expect(page.getByText('That ID and password don’t match an active account.')).toBeVisible();
  await logIn(page, 'QU99-0000', 'not-the-password1');
  await expect(page.getByText('That ID and password don’t match an active account.')).toBeVisible();
});

test('student sees services and a live code; credentials stay in HttpOnly cookies', async ({ page, context }) => {
  await page.goto('/login');
  await expect(page.getByLabel('Student or staff ID')).toBeVisible();
  await page.waitForTimeout(600); // let the entrance finish
  await page.screenshot(shot('01-login'));
  await logIn(page, STUDENT.id, STUDENT.password);
  await expect(page.getByText('Your services')).toBeVisible();
  await expect(page.getByText(STUDENT.name).first()).toBeVisible();
  await expect(page.getByTestId('qr-code').first()).toBeVisible();
  await expect(page.getByText(/New code in \d+ s|s left/).first()).toBeVisible();
  await page.screenshot(shot('02-student-home'));

  const stored = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
  expect(stored).not.toMatch(/eyJ|QA1:|refresh|access/i);
  const cookies = await context.cookies();
  for (const name of ['qa_access', 'qa_refresh']) {
    const cookie = cookies.find((item) => item.name === name);
    expect(cookie, name).toBeTruthy();
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe('Strict');
  }

  await page.getByRole('tab', { name: /QR/ }).or(page.getByLabel(/My QR/)).first().click();
  await expect(page.getByText('My QR code')).toBeVisible();
  await page.screenshot(shot('03-student-qr'));
  await page.getByRole('tab', { name: /Services/ }).or(page.getByLabel(/Services/)).first().click();
  await expect(page.getByText('My services')).toBeVisible();
  await page.screenshot(shot('04-student-services'));
  await page.getByRole('tab', { name: /History/ }).or(page.getByLabel(/History/)).first().click();
  await expect(page.getByRole('heading', { name: 'History' }).or(page.getByText('History').first())).toBeVisible();
  await page.screenshot(shot('05-student-history'));
});

test('the service worker never stores API answers', async ({ page }) => {
  await logIn(page, STUDENT.id, STUDENT.password);
  await expect(page.getByTestId('qr-code').first()).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null || navigator.serviceWorker === undefined, undefined, { timeout: 15_000 }).catch(() => undefined);
  await page.reload();
  await expect(page.getByText('Your services')).toBeVisible();
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) urls.push(new URL(request.url).pathname);
    }
    return urls;
  });
  expect(cached.some((path) => path.startsWith('/api/'))).toBe(false);
  expect(cached.some((path) => path === '/' || path.endsWith('.html'))).toBe(false);
});

test('staff scan a real code through the browser camera and get a committed decision', async ({ baseURL }) => {
  const base = baseURL ?? 'http://localhost:8081';
  const api = await apiRequest.newContext();
  const token = await issueCode(api, base);
  const video = join(tmpdir(), `qa-e2e-${Date.now()}.y4m`);
  writeQrVideo(token, video);

  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`] });
  const context = await browser.newContext({ ...devices['Pixel 7'], baseURL: base, permissions: ['camera'] });
  const page = await context.newPage();
  try {
    await logIn(page, STAFF.id, STAFF.password);
    await expect(page.getByText('Start scanning')).toBeVisible();
    await page.screenshot(shot('06-staff-home'));
    await page.getByText('Start scanning').click();
    const allow = page.getByRole('button', { name: 'Allow camera' });
    if (await allow.isVisible({ timeout: 3000 }).catch(() => false)) await allow.click();

    const verdict = page.locator('[data-testid="verdict-granted"], [data-testid="verdict-denied"]');
    await expect(verdict).toBeVisible({ timeout: 40_000 });
    await page.screenshot(shot('07-staff-verdict'));
    // A committed decision about a validated code names the student; it is never the amber "unknown".
    await expect(page.getByTestId('verdict-unknown')).toHaveCount(0);
    await expect(verdict.getByText(STUDENT.name)).toBeVisible();
    await page.getByRole('button', { name: 'Scan next' }).click();
    await expect(verdict).toHaveCount(0);
  } finally {
    await browser.close();
    await api.dispose();
  }
});
