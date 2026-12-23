import { useSyncExternalStore } from 'react';
import { serverNow } from '@/api/serverClock';

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

/** One interval serves every clock on screen. */
function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((notify) => notify()), 1000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

const MINUTE = 60_000;
const minuteStart = () => Math.floor(serverNow() / MINUTE) * MINUTE;
const second = () => Math.floor(serverNow() / 1000);

/** Server time at the start of the current minute. Re-renders once a minute, not every second. */
export const useNow = (): number => useSyncExternalStore(subscribe, minuteStart, minuteStart);

/** Server time in whole seconds, for countdowns. */
export const useSecond = (): number => useSyncExternalStore(subscribe, second, second);
