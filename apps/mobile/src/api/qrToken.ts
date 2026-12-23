import { ApiError, call } from '@quantum-access/api-client';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { toMs } from '@/utils/time';
import { qa } from './client';
import { noteServerTime, serverNow } from './serverClock';

/**
 * The student's QR code. One loop serves every screen showing it (home card, QR tab, full screen):
 * it asks the server for the code, then checks again now and then, only while the app is in the
 * foreground. The code is permanent; it changes only when an administrator resets it, and the
 * check picks that up. The code exists only in memory.
 *
 * ready: the code. It stays up if a later check can't reach the server.
 * unavailable: the server won't issue a code for this account (inactive): nothing to retry.
 * error: no code could be fetched (offline, server down); retried every few seconds.
 */
export type QrState =
  | { status: 'loading' }
  | { status: 'ready'; token: string }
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
    // Not the end of the code: when the server wants to be asked again.
    const checkAgainAt = toMs(data.expiresAt);
    if (!data.token || !checkAgainAt) throw new ApiError(502, { message: 'The server sent an incomplete code' });
    if (state.status !== 'ready' || state.token !== data.token) publish({ status: 'ready', token: data.token });
    schedule(checkAgainAt - serverNow());
  } catch (error) {
    if (mine !== generation || !running) return;
    const problem = error instanceof ApiError ? error : new ApiError(0, {});
    if (problem.status === 403) {
      publish({ status: 'unavailable', message: problem.message });
      return;
    }
    if (state.status !== 'ready') {
      publish({ status: 'error', offline: problem.status === 0, message: problem.message });
    }
    schedule(problem.status === 429 ? 10_000 : 4000);
  }
}

function start() {
  if (running || appState !== 'active') return;
  running = true;
  if (state.status !== 'ready') publish({ status: 'loading' });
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
