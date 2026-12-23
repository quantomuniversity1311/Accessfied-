import { retryQr, useQrState, type QrState } from '@/api/qrToken';

/**
 * What a screen shows for the student's code.
 * ready: draw it. Anything else: draw no code, only the reason, so nothing looks usable that isn't.
 */
export type QrView = QrState;

export function useQr(): QrView & { retry: () => void } {
  return { ...useQrState(), retry: retryQr };
}
