import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { usePreferences } from '@/store/preferences';
import type { VerificationResult } from '@/types';

const patterns = {
  granted: Haptics.NotificationFeedbackType.Success,
  denied: Haptics.NotificationFeedbackType.Error,
  unknown: Haptics.NotificationFeedbackType.Warning,
};

/** A different buzz for each verdict, and the verdict read aloud for screen readers. */
export function useScanFeedback() {
  const vibrate = usePreferences((state) => state.vibrate);
  return useCallback(
    (result: VerificationResult) => {
      if (vibrate && Platform.OS !== 'web') void Haptics.notificationAsync(patterns[result.outcome]).catch(() => undefined);
      AccessibilityInfo.announceForAccessibility([result.headline, result.student?.name, result.reason].filter(Boolean).join('. '));
    },
    [vibrate],
  );
}
