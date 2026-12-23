import { useMemo, type ReactElement } from 'react';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabSpace } from '@/components/navigation/tabSpace';
import { AppText, LoadingDots } from '@/components/ui';
import { MAX_CONTENT_WIDTH, radius, space, useAppTheme } from '@/theme';
import type { ScanRecord } from '@/types';
import { formatDay, startOfDay } from '@/utils/time';
import { ScanRow } from './ScanRow';

interface ScanLogProps {
  /** Newest first. */
  scans: ScanRecord[];
  now: number;
  view: 'student' | 'staff';
  header: ReactElement;
  empty: ReactElement;
  refreshing: boolean;
  onRefresh: () => void;
  /** Loads the next page, when there is one. */
  onEndReached?: () => void;
  loadingMore?: boolean;
}

/** Scan history grouped by day. Virtualised, because a counter logs hundreds of scans a day. */
export function ScanLog({ scans, now, view, header, empty, refreshing, onRefresh, onEndReached, loadingMore = false }: ScanLogProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const sections = useMemo(() => {
    const days = new Map<number, ScanRecord[]>();
    for (const scan of scans) {
      const day = startOfDay(scan.at);
      const list = days.get(day);
      if (list) list.push(scan);
      else days.set(day, [scan]);
    }
    return [...days].map(([day, data]) => ({ day, data }));
  }, [scans]);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(scan) => scan.id}
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 40 + tabSpace }]}
      showsVerticalScrollIndicator={false}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={12}
      windowSize={9}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.4}
      ListFooterComponent={
        loadingMore ? (
          <View style={styles.more}>
            <LoadingDots color={colors.ink2} size={8} />
          </View>
        ) : undefined
      }
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.ink2} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}
      renderSectionHeader={({ section }) => (
        <View style={styles.day}>
          <AppText variant="supportStrong" color="ink2" accessibilityRole="header">
            {formatDay(section.day, now)}
          </AppText>
          <AppText variant="support" color="ink2" tabular>
            {section.data.length === 1 ? '1 scan' : `${section.data.length} scans`}
            {onEndReached && loadingMore ? '+' : ''}
          </AppText>
        </View>
      )}
      renderItem={({ item, index, section }) => {
        const first = index === 0;
        const last = index === section.data.length - 1;
        return (
          <View style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.line }, first && styles.first, last && styles.last]}>
            <View style={[!first && styles.rule, { borderTopColor: colors.line }]}>
              <ScanRow scan={item} view={view} />
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: space.gutter },
  day: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 20, paddingBottom: 10 },
  item: { paddingHorizontal: 16, borderLeftWidth: 1, borderRightWidth: 1 },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  rule: { borderTopWidth: 1 },
  more: { alignItems: 'center', paddingVertical: 18 },
});
