import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Touchable } from '@/components/ui/Touchable';
import { floatShadow, useAppTheme } from '@/theme';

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
    // The bar floats over the page. The key rises above it, and the container covers that strip
    // too, because Android ignores touches outside a parent, and lets the rest of the strip through.
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View accessibilityRole="tablist" style={styles.items}>
        <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.line }]} />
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
                <View style={[styles.glyph, on && { backgroundColor: colors.tint }]}>
                  <Icon name={item.icon} size={22} color={on ? 'onTint' : 'ink2'} strokeWidth={on ? 2.3 : 1.9} />
                </View>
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
  container: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, pointerEvents: 'box-none' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, top: LIFT, borderWidth: 1, borderRadius: 28, ...floatShadow },
  items: { pointerEvents: 'box-none', flexDirection: 'row', paddingHorizontal: 6, width: '100%', maxWidth: 480, alignSelf: 'center' },
  slot: { flex: 1, alignItems: 'center', pointerEvents: 'box-none' },
  tab: { marginTop: LIFT, height: 66, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 2 },
  glyph: { width: 46, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  // The border is the ring that separates the key from the bar.
  keySmall: { width: 72 },
  key: { width: 82, height: 74, borderWidth: 5, borderRadius: 27, alignItems: 'center', justifyContent: 'center', gap: 3 },
});
