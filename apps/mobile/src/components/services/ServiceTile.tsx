import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText, Icon, StatusLabel, Touchable } from '@/components/ui';
import { tileText } from '@/hooks/useStudent';
import type { ServiceView } from '@/types';
import { radius, useAppTheme } from '@/theme';

/** Half-width card on the student home: what it is, and whether it can be used now. */
export function ServiceTile({ view, onPress }: { view: ServiceView; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const text = tileText(view);
  const small = width < 380;
  return (
    <Touchable
      onPress={onPress}
      accessibilityHint="Opens service details"
      style={[styles.tile, small && styles.small, width < 350 && styles.full, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <View style={[styles.head, small && styles.headSmall]}>
        <Icon name={view.icon} size={small ? 19 : 21} strokeWidth={2} color={view.active ? 'ink' : 'ink3'} />
        <AppText variant="tile" numberOfLines={1} style={styles.shrink}>
          {view.name}
        </AppText>
      </View>
      <View style={styles.lines}>
        <AppText variant="support" color="ink2" numberOfLines={1}>
          {text.line}
        </AppText>
        <StatusLabel kind={view.status} label={text.status} />
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: '45%', borderRadius: radius.card, borderWidth: 1, paddingHorizontal: 15, paddingTop: 15, paddingBottom: 14, gap: 9 },
  small: { paddingHorizontal: 12 },
  // Two columns stop fitting below 350 points.
  full: { flexBasis: '100%' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  headSmall: { gap: 7 },
  lines: { gap: 4 },
  shrink: { flexShrink: 1 },
});
