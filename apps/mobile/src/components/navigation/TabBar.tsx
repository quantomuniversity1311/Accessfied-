import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Touchable } from '@/components/ui/Touchable';
import { useAppTheme } from '@/theme';

export interface TabItem {
  /** Route name inside the tabs folder. */
  name: string;
  label: string;
  icon: IconName;
  /** The main job of the role: drawn as a filled key. One per bar. */
  primary?: boolean;
}

interface TabBarProps extends BottomTabBarProps {
  items: readonly TabItem[];
  /** Routes that use the whole screen, such as the scanner. */
  hiddenOn?: readonly string[];
}

const LIFT = 14;

export function TabBar({ state, emitter, navigateToTab, insets, items, hiddenOn }: TabBarProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const focused = state.routes[state.index];
  if (focused && hiddenOn?.includes(focused.name)) return null;

  return (
    // The key rises above the bar. The container covers that strip too, because Android
    // ignores touches outside a parent, and lets the rest of the strip through.
    <View style={styles.container}>
      <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.line }]} />
      <View accessibilityRole="tablist" style={[styles.items, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {items.map((item) => {
          const route = state.routes.find((entry) => entry.name === item.name);
          if (!route) return null;
          const on = route.key === focused?.key;
          const press = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!on && !event.defaultPrevented) navigateToTab(route.key);
          };
          const shared = { onPress: press, accessibilityRole: 'tab', accessibilityState: { selected: on }, accessibilityLabel: item.label } as const;
          return item.primary ? (
            <View key={item.name} style={styles.slot}>
              <Touchable {...shared} style={[styles.key, width < 360 && styles.keySmall, { backgroundColor: colors.primary, borderColor: colors.surface }]}>
                <Icon name={item.icon} size={25} color="onPrimary" strokeWidth={2.1} />
                <AppText variant="tabActive" color="onPrimary" maxFontSizeMultiplier={1.1}>
                  {item.label}
                </AppText>
              </Touchable>
            </View>
          ) : (
            <View key={item.name} style={styles.slot}>
              <Touchable {...shared} style={styles.tab}>
                <Icon name={item.icon} size={23} color={on ? 'ink' : 'ink2'} strokeWidth={on ? 2.4 : 1.9} />
                <AppText variant={on ? 'tabActive' : 'tab'} color={on ? 'ink' : 'ink2'} maxFontSizeMultiplier={1.1}>
                  {item.label}
                </AppText>
              </Touchable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: -LIFT - 5, pointerEvents: 'box-none' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, top: LIFT + 5, borderTopWidth: 1 },
  items: { pointerEvents: 'box-none', flexDirection: 'row', paddingHorizontal: 6, width: '100%', maxWidth: 560, alignSelf: 'center' },
  slot: { flex: 1, alignItems: 'center', pointerEvents: 'box-none' },
  tab: { marginTop: LIFT + 5, height: 60, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 4 },
  // The border is the ring that separates the key from the bar.
  keySmall: { width: 72 },
  key: { width: 84, height: 76, borderWidth: 5, borderRadius: 25, alignItems: 'center', justifyContent: 'center', gap: 3 },
});
