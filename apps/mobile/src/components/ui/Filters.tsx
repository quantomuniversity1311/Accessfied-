import { ScrollView, StyleSheet, View } from 'react-native';
import { space, useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { Touchable } from './Touchable';

export interface Option<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  /** What is being chosen, for screen readers. */
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** Two to four choices, one always on. */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const { colors, isDark } = useAppTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.segmented, { backgroundColor: colors.sunken }]}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Touchable
            key={option.value}
            pressedScale={0.98}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={option.label}
            style={[styles.segment, on && { backgroundColor: colors.segment }, on && !isDark && styles.lift]}>
            <AppText variant="supportStrong" color={on ? 'ink' : 'ink2'} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {option.label}
            </AppText>
          </Touchable>
        );
      })}
    </View>
  );
}

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

/** One choice in a set. Put it inside a view with the radiogroup role. */
export function Chip({ label, selected, onPress }: ChipProps) {
  const { colors } = useAppTheme();
  return (
    <Touchable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={[styles.chip, { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.line }]}>
      <AppText variant="supportStrong" color={selected ? 'onPrimary' : 'ink'} maxFontSizeMultiplier={1.2}>
        {label}
      </AppText>
    </Touchable>
  );
}

/** Chips on one line that scrolls past the screen edge. */
export function ChipRow<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.bleed} contentContainerStyle={styles.chips}>
      {options.map((option) => (
        <Chip key={option.value} label={option.label} selected={option.value === value} onPress={() => onChange(option.value)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 15 },
  segment: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  lift: { boxShadow: '0 1px 2px rgba(14, 28, 54, 0.14)' },
  chip: { minHeight: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center' },
  bleed: { marginHorizontal: -space.gutter, flexGrow: 0 },
  chips: { gap: 8, paddingHorizontal: space.gutter },
});
