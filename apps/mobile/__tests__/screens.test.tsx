import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { secureTokens } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { useAuthStore } from '@/store/auth';
import { usePreferences } from '@/store/preferences';
import { fixtures, json, server, signedInAs } from './support/server';

jest.setTimeout(30_000);

declare global {
  var cameraGranted: boolean | undefined;
  var cameraCode: string | undefined;
}

beforeEach(async () => {
  server.reset();
  await secureTokens.clear();
  queryClient.clear();
  useAuthStore.setState({ status: 'restoring', user: null, notice: null, splashSeen: true });
  usePreferences.setState({ counterServiceId: null, autoReturn: false });
  globalThis.cameraGranted = false;
  globalThis.cameraCode = undefined;
  server.on('GET', '/api/v1/me/services', { serverTime: fixtures.serverTime, timezone: 'Asia/Kolkata', services: [fixtures.mess] });
  server.on('GET', '/api/v1/me/scans', { items: [] });
  server.on('POST', '/api/v1/me/qr-token', () => json(200, { token: 'QA1:dGVzdC10b2tlbi1mb3ItdGhlLXFyLWNvZGUtb25seS0xMjM0', serverTime: new Date().toISOString(), expiresAt: new Date(Date.now() + 45_000).toISOString(), ttlSeconds: 45 }));
});

const start = async (initialUrl = '/') => {
  await renderRouter('./src/app', { initialUrl });
};

const logIn = async (id: string, password: string) => {
  const field = await screen.findByLabelText('Student or staff ID', {}, { timeout: 8000 });
  await act(async () => fireEvent.changeText(field, id));
  await act(async () => fireEvent.changeText(screen.getByLabelText('Password'), password));
  await act(async () => fireEvent.press(screen.getByLabelText('Log in')));
};

describe('login: the server decides the side', () => {
  it('opens the student side with live services and a code', async () => {
    signedInAs(fixtures.student);
    await start();
    await logIn('QU-TEST-001', 'password123');
    await waitFor(() => expect(screen.getByText('Your services')).toBeTruthy(), { timeout: 8000 });
    expect(screen.getByText('Test Student')).toBeTruthy();
    expect(screen.getAllByText('Mess').length).toBeGreaterThan(0);
    expect(screen.queryByText('Start scanning')).toBeNull();
    await waitFor(() => expect(screen.getAllByTestId('qr-code').length).toBeGreaterThan(0), { timeout: 8000 });
    // The ID is sent lower-cased; the password never leaves the login call.
    expect(server.calls.find((call) => call.path === '/api/v1/auth/login')?.body).toEqual({ loginId: 'qu-test-001', password: 'password123' });
  });

  it('opens the staff side with today’s counts', async () => {
    signedInAs(fixtures.staff);
    await start();
    await logIn('QS-TEST-001', 'password123');
    await waitFor(() => expect(screen.getByText('Start scanning')).toBeTruthy(), { timeout: 8000 });
    expect(screen.getByLabelText('4 granted today')).toBeTruthy();
    expect(screen.getByLabelText('1 denied today')).toBeTruthy();
    expect(screen.queryByText('Your services')).toBeNull();
  });

  it('turns administrators away', async () => {
    signedInAs(fixtures.admin);
    await start();
    await logIn('admin', 'password123');
    await waitFor(() => expect(screen.getByText('Administrator accounts use the admin dashboard.')).toBeTruthy(), { timeout: 8000 });
    expect(await secureTokens.get()).toBeNull();
  });

  it('gives one message for any wrong ID, password or inactive account', async () => {
    server.on('POST', '/api/v1/auth/login', () => json(401, { code: 'INVALID_CREDENTIALS', message: 'Invalid login ID or password' }));
    await start();
    await logIn('nobody', 'wrongpass1');
    await waitFor(() => expect(screen.getByText('That ID and password don’t match an active account.')).toBeTruthy(), { timeout: 8000 });
  });

  it('keeps people out without an account', async () => {
    await start('/staff');
    await waitFor(() => expect(screen.getByLabelText('Log in')).toBeTruthy(), { timeout: 8000 });
    expect(screen.queryByText('Start scanning')).toBeNull();
  });

  it('asks for a new password before anything else after a temporary one', async () => {
    signedInAs({ ...fixtures.student, mustChangePassword: true });
    await start();
    await logIn('QU-TEST-001', 'Temp12345');
    await waitFor(() => expect(screen.getByText('Choose a new password')).toBeTruthy(), { timeout: 8000 });
    expect(screen.queryByText('Your services')).toBeNull();
    expect(screen.queryByLabelText('Back')).toBeNull();
  });
});

describe('student code', () => {
  it('shows no code while offline, only the reason', async () => {
    signedInAs(fixtures.student);
    server.on('POST', '/api/v1/me/qr-token', () => Promise.reject(new TypeError('Network request failed')));
    await start();
    await logIn('QU-TEST-001', 'password123');
    await waitFor(() => expect(screen.getByText('Your services')).toBeTruthy(), { timeout: 8000 });
    await waitFor(() => expect(screen.getAllByTestId('qr-error').length).toBeGreaterThan(0), { timeout: 8000 });
    expect(screen.queryByTestId('qr-code')).toBeNull();
  });
});

describe('scanner', () => {
  it('shows an unknown outcome as amber, then retries with the same request ID', async () => {
    signedInAs(fixtures.staff);
    globalThis.cameraGranted = true;
    globalThis.cameraCode = 'QA1:c2Nhbm5lZC1jb2Rl';
    let calls = 0;
    server.on('POST', '/api/v1/scans/verify', () => {
      calls += 1;
      if (calls === 1) return Promise.reject(new TypeError('Network request failed'));
      return json(200, { scanId: 's-1', decision: 'GRANTED', reasonCode: 'OK', service: 'Mess', session: 'Lunch', scannedAt: fixtures.serverTime, student: { id: 'QU-TEST-001', name: 'Test Student', hasPhoto: false }, usage: { used: 1, max: 1, remaining: 0 }, replayed: false });
    });
    await start();
    await logIn('QS-TEST-001', 'password123');
    await waitFor(() => expect(screen.getByText('Start scanning')).toBeTruthy(), { timeout: 8000 });
    await act(async () => fireEvent.press(screen.getByText('Start scanning')));

    await act(async () => fireEvent.press(await screen.findByTestId('fake-camera', {}, { timeout: 8000 })));
    await waitFor(() => expect(screen.getByTestId('verdict-unknown')).toBeTruthy(), { timeout: 8000 });
    expect(screen.getByText('Result unknown')).toBeTruthy();
    expect(screen.queryByText('Access granted')).toBeNull();

    await act(async () => fireEvent.press(screen.getByText('Retry this scan')));
    await waitFor(() => expect(screen.getByTestId('verdict-granted')).toBeTruthy(), { timeout: 8000 });
    expect(screen.getByText('Test Student')).toBeTruthy();

    const keys = server.calls.filter((call) => call.path === '/api/v1/scans/verify').map((call) => call.headers.get('Idempotency-Key'));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('session', () => {
  it('returns to login with a notice when the server ends the session', async () => {
    signedInAs(fixtures.student);
    await start();
    await logIn('QU-TEST-001', 'password123');
    await waitFor(() => expect(screen.getByText('Your services')).toBeTruthy(), { timeout: 8000 });

    server.on('GET', '/api/v1/me/services', () => json(401, { code: 'UNAUTHENTICATED', message: 'Please log in again' }));
    server.on('POST', '/api/v1/auth/refresh', () => json(401, { code: 'UNAUTHENTICATED', message: 'Please log in again' }));
    await act(async () => {
      await queryClient.refetchQueries();
    });
    await waitFor(() => expect(screen.getByText('Your session ended. Log in again.')).toBeTruthy(), { timeout: 8000 });
    expect(await secureTokens.get()).toBeNull();
    // No code from the ended session is left anywhere.
    expect(screen.queryAllByTestId('qr-code')).toHaveLength(0);
  });
});
