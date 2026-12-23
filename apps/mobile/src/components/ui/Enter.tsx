import { useEffect, type PropsWithChildren } from 'react';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

/**
 * Blocks of a page rise in one after another, once. Follows the system Reduce Motion setting.
 * Only opacity and offset change. An `entering` layout animation would take the block out of
 * the page flow on the web.
 */
export function Enter({ order = 0, children }: PropsWithChildren<{ order?: number }>) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withDelay(order * 55, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) })));
  }, [shown, order]);
  const animated = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: (1 - shown.get()) * 14 }] }));
  return <Animated.View style={animated}>{children}</Animated.View>;
}
