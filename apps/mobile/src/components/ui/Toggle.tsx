import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Touchable } from './Touchable';

interface ToggleRowProps {
  label: string;
  /** Second line, used when something needs explaining. */
  note?: string;
  icon?: IconName;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** The whole row is the switch, so the target is never small. */
export function ToggleRow({ label, note, icon, value, onChange }: ToggleRowProps) {
  const { colors } = useAppTheme();
  const progress = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    progress.set(withTiming(value ? 1 : 0, { duration: 160 }));
  }, [progress, value]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: progress.get() * 20 }] }));
  return (
    <Touchable
      pressedScale={1}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      accessibilityHint={note}
      onPress={() => onChange(!value)}
      style={styles.row}>
      {icon ? <Icon name={icon} color="ink2" /> : null}
      <View style={styles.text}>
        <AppText variant="rowSmall">{label}</AppText>
        {note ? (
          <AppText variant="caption" color="ink2">
            {note}
          </AppText>
        ) : null}
      </View>
      <View style={[styles.track, { backgroundColor: value ? colors.primary : colors.outline }]}>
        <Animated.View style={[styles.thumb, { backgroundColor: value ? colors.onPrimary : '#FFFFFF' }, thumb]} />
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  text: { flex: 1, gap: 2 },
  track: { width: 52, height: 32, borderRadius: 10, padding: 4 },
  thumb: { width: 24, height: 24, borderRadius: 7 },
});
