import * as Brightness from 'expo-brightness';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Turns the screen up while a QR screen is open and puts it back after.
 * `supported` is null until the phone has answered, then false on the web and on
 * devices without the API, where the screen labels the control as simulated.
 */
export function useScreenBrightness(enabled: boolean): { supported: boolean | null } {
  const [supported, setSupported] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    Brightness.isAvailableAsync()
      .then((available) => mounted && setSupported(available))
      .catch(() => mounted && setSupported(false));
    return () => {
      mounted = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!enabled || !supported) return;
      let previous: number | undefined;
      let closed = false;
      const restore = () => {
        if (Platform.OS === 'android') return Brightness.restoreSystemBrightnessAsync();
        return previous === undefined ? undefined : Brightness.setBrightnessAsync(previous);
      };
      void (async () => {
        previous = await Brightness.getBrightnessAsync();
        await Brightness.setBrightnessAsync(1);
        // The screen may have closed while the phone was answering.
        if (closed) await restore();
      })().catch(() => undefined);
      return () => {
        closed = true;
        void Promise.resolve(restore()).catch(() => undefined);
      };
    }, [enabled, supported]),
  );

  return { supported };
}
