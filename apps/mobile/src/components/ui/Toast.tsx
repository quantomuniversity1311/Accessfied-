import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToastStore } from '@/store/toast';
import { useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { StatusMark } from './Status';

/** One short confirmation at a time, clear of the tab bar. */
export function ToastHost() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { message, id, hide } = useToastStore();

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(hide, 2600);
    return () => clearTimeout(timer);
  }, [message, id, hide]);

  if (!message) return null;
  return (
    <Animated.View
      key={id}
      entering={FadeInDown.duration(200)}
      exiting={FadeOutDown.duration(160)}
      accessibilityLiveRegion="polite"
      style={[styles.toast, { bottom: insets.bottom + 96, backgroundColor: colors.primary }]}>
      <StatusMark kind="granted" size={16} />
      <AppText variant="rowSmall" color="onPrimary">
        {message}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: { position: 'absolute', pointerEvents: 'none', alignSelf: 'center', maxWidth: 340, minHeight: 48, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingVertical: 12 },
});
