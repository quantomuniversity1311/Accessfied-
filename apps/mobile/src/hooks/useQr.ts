import { retryQr, useQrState } from '@/api/qrToken';
import { QR_REFRESH_LEAD_MS } from '@/config';
import { useSecond } from './useNow';

/**
 * What a screen shows for the student's code.
 * ready: draw it. secondsLeft counts to the next code; 0 while the next one is on its way.
 * Anything else: draw no code, only the reason, because an expired or missing code must not look usable.
 */
export type QrView =
  | { kind: 'ready'; token: string; secondsLeft: number; total: number }
  | { kind: 'loading' }
  | { kind: 'expired'; offline: boolean }
  | { kind: 'unavailable'; message: string }
  | { kind: 'error'; offline: boolean; message: string };

export function useQr(): QrView & { retry: () => void } {
  const state = useQrState();
  const now = useSecond() * 1000;
  const retry = retryQr;
  if (state.status === 'ready') {
    if (state.expiresAt <= now) return { kind: 'expired', offline: false, retry };
    const refreshAt = state.expiresAt - QR_REFRESH_LEAD_MS;
    return {
      kind: 'ready',
      token: state.token,
      secondsLeft: Math.max(0, Math.ceil((refreshAt - now) / 1000)),
      total: Math.max(1, Math.round((refreshAt - state.issuedAt) / 1000)),
      retry,
    };
  }
  if (state.status === 'loading') return { kind: 'loading', retry };
  if (state.status === 'unavailable') return { kind: 'unavailable', message: state.message, retry };
  return { kind: 'error', offline: state.offline, message: state.message, retry };
}
