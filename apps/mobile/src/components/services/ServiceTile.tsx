import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText, IconTile, StatusLabel, Touchable } from '@/components/ui';
import { tileText } from '@/hooks/useStudent';
import type { ServiceView } from '@/types';
import { radius, softShadow, useAppTheme } from '@/theme';

/** Half-width card on the student home: what it is, and whether it can be used now. */
export function ServiceTile({ view, onPress }: { view: ServiceView; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const text = tileText(view);
  return (
    <Touchable onPress={onPress} accessibilityHint="Opens service details" style={[styles.tile, width < 380 && styles.small, width < 350 && styles.full, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <IconTile name={view.icon} size={44} muted={!view.active} />
      <View style={styles.lines}>
        <AppText variant="tile" numberOfLines={1}>
          {view.name}
        </AppText>
        <AppText variant="support" color="ink2" numberOfLines={1}>
          {text.line}
        </AppText>
      </View>
      <StatusLabel kind={view.status} label={text.status} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: '45%', borderRadius: radius.card, borderWidth: 1, padding: 15, gap: 11, ...softShadow },
  small: { paddingHorizontal: 12 },
  // Two columns stop fitting below 350 points.
  full: { flexBasis: '100%' },
  lines: { gap: 1 },
});
