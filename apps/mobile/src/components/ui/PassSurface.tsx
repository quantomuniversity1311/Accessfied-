import { useId, type PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useAppTheme } from '@/theme';
import { MarkField } from './Brand';

interface PassSurfaceProps {
  style?: StyleProp<ViewStyle>;
  /** The oversized brand mark behind the content: its size and place. */
  mark?: { size: number; style: ViewStyle };
}

/** The deep navy to plum surface shared by the digital ID, the counter, login and splash. */
export function PassSurface({ children, style, mark }: PropsWithChildren<PassSurfaceProps>) {
  const { colors } = useAppTheme();
  // Gradient ids are global on the web, so every surface needs its own.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={[styles.surface, { backgroundColor: colors.pass }, style]}>
      <View aria-hidden style={styles.art}>
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={`base${id}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors.pass} />
              <Stop offset="0.55" stopColor={colors.passMid} />
              <Stop offset="1" stopColor={colors.passEnd} />
            </LinearGradient>
            <RadialGradient id={`glow${id}`} cx="1" cy="0" r="0.75">
              <Stop offset="0" stopColor={colors.live} stopOpacity="0.38" />
              <Stop offset="1" stopColor={colors.live} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#base${id})`} />
          <Rect width="100%" height="100%" fill={`url(#glow${id})`} />
        </Svg>
        {mark ? <MarkField size={mark.size} color="rgba(255, 255, 255, 0.055)" style={mark.style} /> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: { overflow: 'hidden' },
  art: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
});
