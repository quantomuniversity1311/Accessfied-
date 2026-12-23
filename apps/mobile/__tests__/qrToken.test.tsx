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

  it('shows nothing to retry when the server won’t issue a code', async () => {
    server.on('POST', '/api/v1/me/qr-token', () => json(403, { code: 'FORBIDDEN', message: 'This account can’t use services right now' }));
    const { result, unmount } = await renderHook(() => useQrState());
    await waitFor(() => expect(result.current).toMatchObject({ status: 'unavailable' }));
    await act(async () => unmount());
  });
});
