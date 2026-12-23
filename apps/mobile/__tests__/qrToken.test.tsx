import { act, renderHook, waitFor } from '@testing-library/react-native';
import { resetQr, useQrState } from '@/api/qrToken';
import { json, server } from './support/server';

const issued = (token: string) => () =>
  json(200, { token, expiresAt: new Date(Date.now() + 45_000).toISOString(), serverTime: new Date().toISOString(), ttlSeconds: 45 });

describe('student code loop', () => {
  it('shows a code from the server, then drops it at once on logout', async () => {
    server.on('POST', '/api/v1/me/qr-token', issued('QA1:first'));
    const { result } = await renderHook(() => useQrState());
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', token: 'QA1:first' }));

    await act(async () => resetQr());
    expect(result.current.status).toBe('loading');
    expect(JSON.stringify(result.current)).not.toContain('QA1:');
  });

  it('keeps the same code up when a later check fails, and swaps it after a reset', async () => {
    jest.useFakeTimers();
    try {
      server.on('POST', '/api/v1/me/qr-token', issued('QA1:mine'));
      const { result, unmount } = await renderHook(() => useQrState());
      await act(async () => jest.advanceTimersByTimeAsync(1000));
      expect(result.current).toEqual({ status: 'ready', token: 'QA1:mine' });

      server.on('POST', '/api/v1/me/qr-token', () => Promise.reject(new TypeError('Network request failed')));
      await act(async () => jest.advanceTimersByTimeAsync(120_000));
      expect(result.current).toEqual({ status: 'ready', token: 'QA1:mine' });

      server.on('POST', '/api/v1/me/qr-token', issued('QA1:reset'));
      await act(async () => jest.advanceTimersByTimeAsync(60_000));
      expect(result.current).toEqual({ status: 'ready', token: 'QA1:reset' });
      await act(async () => unmount());
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows nothing to retry when the server won’t issue a code', async () => {
    server.on('POST', '/api/v1/me/qr-token', () => json(403, { code: 'FORBIDDEN', message: 'This account can’t use services right now' }));
    const { result, unmount } = await renderHook(() => useQrState());
    await waitFor(() => expect(result.current).toMatchObject({ status: 'unavailable' }));
    await act(async () => unmount());
  });
});
