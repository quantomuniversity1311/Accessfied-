import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scannerColors } from '@/theme';

const LINE = 6;

/** Rounded corner brackets, cut from the shape of a QR marker. */
export function Corners({ size, color = scannerColors.ink }: { size: number; color?: string }) {
  const edge = LINE / 2;
  const far = size - edge;
  const r = size * 0.123;
  const arm = size * 0.225;
  const path = [
    `M${edge} ${arm}V${r + edge}A${r} ${r} 0 0 1 ${r + edge} ${edge}H${arm}`,
    `M${size - arm} ${edge}H${far - r}A${r} ${r} 0 0 1 ${far} ${r + edge}V${arm}`,
    `M${far} ${size - arm}V${far - r}A${r} ${r} 0 0 1 ${far - r} ${far}H${size - arm}`,
    `M${arm} ${far}H${r + edge}A${r} ${r} 0 0 1 ${edge} ${far - r}V${size - arm}`,
  ].join('');
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={StyleSheet.absoluteFill} aria-hidden>
      <Path d={path} fill="none" stroke={color} strokeWidth={LINE} strokeLinecap="round" />
    </Svg>
  );
}

/** Scanning frame with the magenta line that says the scanner is live. */
export function ScanFrame({ size, active }: { size: number; active: boolean }) {
  const travel = size * 0.34;
  const offset = useSharedValue(-travel);
  useEffect(() => {
    offset.set(-travel);
    offset.set(withRepeat(withTiming(travel, { duration: 1200, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [offset, travel]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  return (
    <View style={{ width: size, height: size }}>
      <Corners size={size} />
      {active ? <Animated.View style={[styles.line, { top: size / 2 - 2, left: size * 0.095, right: size * 0.095 }, line]} /> : null}
    </View>
  );
}

/** Darkens everything outside the frame. */
export function Scrim({ width, height, frame }: { width: number; height: number; frame: { x: number; y: number; size: number } }) {
  const { x, y, size } = frame;
  const r = size * 0.134;
  const hole = `M${x + r} ${y}H${x + size - r}A${r} ${r} 0 0 1 ${x + size} ${y + r}V${y + size - r}A${r} ${r} 0 0 1 ${x + size - r} ${y + size}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + size - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  return (
    <Svg width={width} height={height} style={styles.scrim} aria-hidden>
      <Path d={`M0 0H${width}V${height}H0Z${hole}`} fill={scannerColors.scrim} fillRule="evenodd" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  line: { position: 'absolute', height: 4, borderRadius: 2, backgroundColor: scannerColors.live },
});
