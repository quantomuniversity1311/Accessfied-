import { useEffect, type PropsWithChildren } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';
import { useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

interface MessageProps {
  icon: IconName;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}

/** Empty and error states: what happened and the one thing to do next. */
export function Message({ icon, title, body, action }: MessageProps) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.message}>
      <View style={styles.sign}>
        <Svg width={104} height={104} viewBox="0 0 64 64" style={StyleSheet.absoluteFill} aria-hidden>
          <Rect x={5} y={5} width={54} height={54} rx={17} fill="none" stroke={colors.lineStrong} strokeWidth={4} />
        </Svg>
        <Icon name={icon} size={42} color="ink2" strokeWidth={1.7} />
      </View>
      <View style={styles.words}>
        <AppText variant="message" align="center" accessibilityRole="header">
          {title}
        </AppText>
        <AppText color="ink2" align="center">
          {body}
        </AppText>
      </View>
      {action ? <Button label={action.label} variant="secondary" onPress={action.onPress} style={styles.action} /> : null}
    </View>
  );
}

export function Banner({ icon = 'wifiOff', text }: { icon?: IconName; text: string }) {
  const { colors } = useAppTheme();
  return (
    <View accessible accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.banner, { backgroundColor: colors.warnTint }]}>
      <Icon name={icon} size={21} color="warn" strokeWidth={2.1} />
      <AppText variant="supportStrong" color="warn" style={styles.fill}>
        {text}
      </AppText>
    </View>
  );
}

/** Wraps a group of bones so they breathe together. */
export function Skeleton({ children, label }: PropsWithChildren<{ label: string }>) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.set(withRepeat(withSequence(withTiming(0.55, { duration: 700 }), withTiming(1, { duration: 700 })), -1));
  }, [opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={animated}>
      {children}
    </Animated.View>
  );
}

export function Bone({ width = '100%', height, round = 8, color }: { width?: DimensionValue; height: number; round?: number; color?: string }) {
  const { colors } = useAppTheme();
  return <View style={{ width, height, borderRadius: round, backgroundColor: color ?? colors.skeleton }} />;
}

const styles = StyleSheet.create({
  message: { alignItems: 'center', gap: 22, paddingVertical: 48, paddingHorizontal: 16 },
  sign: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center' },
  words: { gap: 8 },
  action: { minHeight: 52, paddingHorizontal: 24 },
  banner: { minHeight: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  fill: { flex: 1 },
});
