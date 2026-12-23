import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface TouchableProps extends Omit<PressableProps, 'style' | 'children'> {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Size while pressed. Use 1 for full-width rows, where only the fade should show. */
  pressedScale?: number;
}

/** Pressable with quick, shared press feedback. Follows the system Reduce Motion setting. */
export function Touchable({ children, style, pressedScale = 0.97, accessibilityState, disabled, onPressIn, onPressOut, ...rest }: TouchableProps) {
  const pressed = useSharedValue(0);
  const animated = useAnimatedStyle(() => ({
    opacity: 1 - pressed.get() * 0.18,
    transform: [{ scale: 1 - pressed.get() * (1 - pressedScale) }],
  }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      // The aria props say the same as accessibilityState, and are the only form the web build reads.
      accessibilityState={{ ...accessibilityState, disabled: disabled ?? undefined }}
      aria-checked={accessibilityState?.checked}
      aria-selected={accessibilityState?.selected}
      aria-busy={accessibilityState?.busy}
      onPressIn={(event) => {
        pressed.set(withTiming(1, { duration: 90 }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.set(withTiming(0, { duration: 160 }));
        onPressOut?.(event);
      }}
      style={[style, animated]}>
      {children}
    </AnimatedPressable>
  );
}
