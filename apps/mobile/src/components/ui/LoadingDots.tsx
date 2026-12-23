import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

function Dot({ index, color, size }: { index: number; color: string; size: number }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.set(withDelay(index * 160, withRepeat(withSequence(withTiming(0.3, { duration: 420 }), withTiming(1, { duration: 420 })), -1)));
  }, [index, opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: color }, animated]} />;
}

/** Three QR modules taking turns. */
export function LoadingDots({ color, size = 9 }: { color: string; size?: number }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={[styles.row, { gap: size * 0.7 }]}>
      {[0, 1, 2].map((index) => (
        <Dot key={index} index={index} color={color} size={size} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row' } });
