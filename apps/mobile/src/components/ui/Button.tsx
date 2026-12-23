import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { radius, useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { LoadingDots } from './LoadingDots';
import { Touchable } from './Touchable';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  /** Fixed colours for navy cards, the scanner and verdict screens. */
  tone?: { background: string; ink: string; outline?: string };
  large?: boolean;
  /** Smaller text for tight spots. Keep the height at 44 or more. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, variant = 'primary', icon, loading = false, disabled = false, tone, large = false, compact = false, style }: ButtonProps) {
  const { colors } = useAppTheme();
  const base =
    tone ??
    (disabled
      ? { background: colors.sunken, ink: colors.ink3 }
      : variant === 'primary'
        ? { background: colors.primary, ink: colors.onPrimary }
        : { background: 'transparent', ink: colors.ink, outline: colors.outline });
  return (
    <Touchable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy: loading }}
      style={[styles.button, large && styles.large, { backgroundColor: base.background }, base.outline ? { borderWidth: 1.5, borderColor: base.outline } : null, style]}>
      {loading ? <LoadingDots color={base.ink} size={8} /> : icon ? <Icon name={icon} size={large ? 25 : compact ? 17 : 20} color={base.ink} strokeWidth={2.2} /> : null}
      <AppText variant={large ? 'name' : compact ? 'supportStrong' : 'button'} color={base.ink} maxFontSizeMultiplier={1.2} numberOfLines={1}>
        {label}
      </AppText>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 56, borderRadius: radius.button, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  large: { minHeight: 66, borderRadius: 22, gap: 12 },
});
