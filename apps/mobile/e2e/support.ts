import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { APIRequestContext, Page } from '@playwright/test';

/** Fictional dev-seed accounts (backend DevSeed.java). */
export const STUDENT = { id: 'QU24-0187', password: 'student123', name: 'Aarav Sharma' };
export const STAFF = { id: 'QS-0412', password: 'staff1234', name: 'Suresh Panwar' };

export async function logIn(page: Page, id: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Student or staff ID').fill(id);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

/** A fresh code for the student, as their phone would get it. */
export async function issueCode(request: APIRequestContext, base: string): Promise<string> {
  const login = await request.post(`${base}/api/v1/auth/login`, {
    headers: { 'X-QA-Client': 'native' },
    data: { loginId: STUDENT.id.toLowerCase(), password: STUDENT.password },
  });
  const { accessToken } = (await login.json()) as { accessToken: string };
  const issued = await request.post(`${base}/api/v1/me/qr-token`, { headers: { 'X-QA-Client': 'native', Authorization: `Bearer ${accessToken}` } });
  const { token } = (await issued.json()) as { token: string };
  return token;
}

/**
 * Writes a Y4M video of the code for Chromium's fake camera, so the browser's real decoding path
 * reads it: getUserMedia, then BarcodeDetector or the ZXing WebAssembly fallback.
 */
export function writeQrVideo(token: string, file: string) {
  const require = createRequire(join(__dirname, '..', 'package.json'));
  const createQr = require('qrcode-generator') as (type: number, level: string) => { addData(d: string): void; make(): void; getModuleCount(): number; isDark(r: number, c: number): boolean };
  const qr = createQr(0, 'M');
  qr.addData(token);
  qr.make();
  const count = qr.getModuleCount();
  const width = 640;
  const height = 480;
  const cell = Math.floor(360 / (count + 8));
  const size = cell * (count + 8);
  const left = Math.floor((width - size) / 2);
  const top = Math.floor((height - size) / 2);
  const luma = Buffer.alloc(width * height, 40);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const row = Math.floor(y / cell) - 4;
      const col = Math.floor(x / cell) - 4;
      const dark = row >= 0 && col >= 0 && row < count && col < count && qr.isDark(row, col);
      luma[(top + y) * width + left + x] = dark ? 16 : 235;
    }
  }
  const chroma = Buffer.alloc((width / 2) * (height / 2), 128);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), luma, chroma, chroma]);
  const header = Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`);
  writeFileSync(file, Buffer.concat([header, ...Array.from({ length: 10 }, () => frame)]));
}
