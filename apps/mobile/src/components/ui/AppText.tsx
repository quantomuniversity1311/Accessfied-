import { StyleSheet, Text, type TextProps } from 'react-native';
import { textVariants, useAppTheme, type ColorName, type TextVariant } from '@/theme';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  /** A theme colour name, or a literal colour on fixed-colour screens. */
  color?: ColorName | (string & {});
  align?: 'left' | 'center' | 'right';
  /** Equal-width digits, for anything that ticks or lines up. */
  tabular?: boolean;
}

export function AppText({ variant = 'body', color = 'ink', align, tabular, style, ...rest }: AppTextProps) {
  const { colors } = useAppTheme();
  const value = color in colors ? colors[color as ColorName] : color;
  return <Text maxFontSizeMultiplier={1.4} {...rest} style={[textVariants[variant], { color: value, textAlign: align }, tabular && styles.tabular, style]} />;
}

const styles = StyleSheet.create({ tabular: { fontVariant: ['tabular-nums'] } });
