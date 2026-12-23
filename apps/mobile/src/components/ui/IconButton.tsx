import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Touchable } from './Touchable';

interface IconButtonProps {
  icon: IconName;
  /** Read by screen readers; the button has no visible text. */
  label: string;
  onPress: () => void;
  /** Magenta mark for something new. */
  badge?: boolean;
  /** No surface or border, for top bars. */
  plain?: boolean;
}

export function IconButton({ icon, label, onPress, badge = false, plain = false }: IconButtonProps) {
  const { colors } = useAppTheme();
  return (
    <Touchable onPress={onPress} accessibilityLabel={label} style={[styles.button, plain ? null : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }]}>
      <Icon name={icon} size={plain ? 24 : 22} strokeWidth={plain ? 2 : 1.9} />
      {badge ? <View style={[styles.badge, { backgroundColor: colors.live, borderColor: colors.surface }]} /> : null}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 8, right: 9, width: 14, height: 14, borderRadius: 5, borderWidth: 2 },
});
