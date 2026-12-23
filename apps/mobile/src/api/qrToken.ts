import { ApiError, call } from '@quantum-access/api-client';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { QR_REFRESH_LEAD_MS } from '@/config';
import { toMs } from '@/utils/time';
import { qa } from './client';
import { noteServerTime, serverNow } from './serverClock';

/**
 * The student's QR code. One loop serves every screen showing it (home card, QR tab, full screen):
 * it asks the server for a code, then for the next one shortly before this one expires, and only
 * while the app is in the foreground. The code exists only in memory.
 *
 * ready: a code that is still valid by the server's clock.
 * unavailable: the server won't issue a code for this account (inactive): nothing to retry.
 * error: no code could be fetched (offline, server down); retried every few seconds.
 */
export type QrState =
  | { status: 'loading' }
  | { status: 'ready'; token: string; issuedAt: number; expiresAt: number }
  | { status: 'unavailable'; message: string }
  | { status: 'error'; offline: boolean; message: string };

let state: QrState = { status: 'loading' };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
// Some environments (web before first focus, test renderers) report no state: treat that as foreground.
let appState: string = typeof AppState.currentState === 'string' ? AppState.currentState : 'active';
let running = false;
let generation = 0;

function publish(next: QrState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function schedule(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void fetchToken(), Math.max(1000, ms));
}

async function fetchToken() {
  const mine = ++generation;
  try {
    const { data } = await call(() => qa.api.POST('/api/v1/me/qr-token'));
    if (mine !== generation || !running) return;
    noteServerTime(data.serverTime);
    const expiresAt = toMs(data.expiresAt);
    if (!data.token || !expiresAt) throw new ApiError(502, { message: 'The server sent an incomplete code' });
    publish({ status: 'ready', token: data.token, issuedAt: toMs(data.serverTime) ?? serverNow(), expiresAt });
    schedule(expiresAt - serverNow() - QR_REFRESH_LEAD_MS);
  } catch (error) {
    if (mine !== generation || !running) return;
    const problem = error instanceof ApiError ? error : new ApiError(0, {});
    if (problem.status === 403) {
      publish({ status: 'unavailable', message: problem.message });
      return;
    }
    // Keep showing the current code while it is still valid; the screen hides it once it expires.
    if (state.status !== 'ready' || state.expiresAt <= serverNow()) {
      publish({ status: 'error', offline: problem.status === 0, message: problem.message });
    }
    schedule(problem.status === 429 ? 10_000 : 4000);
  }
}

function start() {
  if (running || appState !== 'active') return;
  running = true;
  // A code from before the app went to the background is likely stale: get a fresh one.
  if (state.status !== 'ready' || state.expiresAt - serverNow() < QR_REFRESH_LEAD_MS) publish({ status: 'loading' });
  void fetchToken();
}

function stop() {
  running = false;
  generation++;
  clearTimeout(timer);
}

AppState.addEventListener('change', (next) => {
  appState = next;
  if (next === 'active' && listeners.size > 0) start();
  else if (next !== 'active') stop();
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stop();
      // Nothing keeps a code once no screen shows it.
      state = { status: 'loading' };
    }
  };
}

/** Retry at once, such as from a "Try again" button. */
export function retryQr() {
  if (!running) return;
  publish({ status: 'loading' });
  void fetchToken();
}

/** Drops any code at once, on logout or when the session ends. Screens still open show no code. */
export function resetQr() {
  stop();
  publish({ status: 'loading' });
}

export const useQrState = (): QrState => useSyncExternalStore(subscribe, () => state, () => state);
