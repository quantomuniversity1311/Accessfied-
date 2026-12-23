import { Children, Fragment, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radius, softShadow, useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { Touchable } from './Touchable';

/** Card: a surface, a hairline and a soft shadow. */
export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const { colors } = useAppTheme();
  return <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }, style]}>{children}</View>;
}

/** Card whose children are rows, split by hairlines. */
export function List({ children }: PropsWithChildren) {
  const { colors } = useAppTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <Card style={styles.list}>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? <View style={[styles.rule, { backgroundColor: colors.line }]} /> : null}
          {row}
        </Fragment>
      ))}
    </Card>
  );
}

interface SectionProps {
  title: string;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}

export function Section({ title, action, children }: SectionProps) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <AppText variant="section" accessibilityRole="header">
          {title}
        </AppText>
        {action ? (
          <Touchable onPress={action.onPress} hitSlop={12} accessibilityLabel={`${action.label}: ${title.toLowerCase()}`} style={styles.action}>
            <AppText variant="supportStrong" color="ink2">
              {action.label}
            </AppText>
          </Touchable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, padding: 16, ...softShadow },
  list: { padding: 0, paddingHorizontal: 16 },
  rule: { height: 1 },
  section: { gap: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24 },
  action: { minWidth: 48, minHeight: 24, alignItems: 'flex-end', justifyContent: 'center' },
});
