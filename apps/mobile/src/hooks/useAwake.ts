import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useId } from 'react';

/**
 * Keeps the screen on while mounted. The library's own hook throws when a screen closes
 * before the lock was granted, so this one waits for it.
 */
export function useAwake() {
  const tag = useId();
  useEffect(() => {
    const lock = activateKeepAwakeAsync(tag).then(
      () => true,
      () => false,
    );
    return () => {
      void lock.then((held) => (held ? deactivateKeepAwake(tag) : undefined)).catch(() => undefined);
    };
  }, [tag]);
}
