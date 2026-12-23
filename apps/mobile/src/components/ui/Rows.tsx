import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Touchable } from './Touchable';

export function InfoRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.info}>
      <Icon name={icon} size={21} color="ink2" />
      <View style={styles.fill}>
        <AppText variant="caption" color="ink2">
          {label}
        </AppText>
        <AppText variant="rowSmall">{value}</AppText>
      </View>
    </View>
  );
}

interface LinkRowProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  detail?: string;
  /** Red, with no arrow: the row does something instead of opening a page. */
  danger?: boolean;
}

export function LinkRow({ icon, label, onPress, detail, danger = false }: LinkRowProps) {
  return (
    <Touchable pressedScale={1} onPress={onPress} accessibilityLabel={label} style={styles.link}>
      <Icon name={icon} size={21} color={danger ? 'no' : 'ink2'} />
      <AppText variant="rowSmall" color={danger ? 'no' : 'ink'} style={styles.fill}>
        {label}
      </AppText>
      {detail ? (
        <AppText variant="support" color="ink2">
          {detail}
        </AppText>
      ) : null}
      {danger ? null : <Icon name="chevron" size={18} color="ink3" strokeWidth={2} />}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  info: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  link: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  fill: { flex: 1 },
});
