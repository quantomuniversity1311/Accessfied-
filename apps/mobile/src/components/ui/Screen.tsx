import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabSpace } from '@/components/navigation/tabSpace';
import { MAX_CONTENT_WIDTH, space, useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

interface ScreenProps {
  children: ReactNode;
  /** Large title at the top of a tab. */
  title?: string;
  /** Shows a back button above the title. */
  onBack?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Space between blocks. */
  gap?: number;
}

/** Scrolling page: safe areas, gutters, tablet width and pull to refresh in one place. */
export function Screen({ children, title, onBack, refreshing = false, onRefresh, gap = space.xl }: ScreenProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.page, { gap, paddingTop: insets.top + (onBack ? 4 : 14), paddingBottom: insets.bottom + 40 + tabSpace }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.ink2} colors={[colors.primary]} progressBackgroundColor={colors.surface} /> : undefined}>
      {title || onBack ? <PageTitle title={title} onBack={onBack} /> : null}
      {children}
    </ScrollView>
  );
}

export function PageTitle({ title, onBack }: { title?: string; onBack?: () => void }) {
  return (
    <View style={styles.head}>
      {onBack ? (
        <View style={styles.back}>
          <IconButton icon="back" label="Back" plain onPress={onBack} />
        </View>
      ) : null}
      {title ? (
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: space.gutter },
  head: { gap: 4, marginBottom: -8 },
  back: { marginLeft: -12 },
});
