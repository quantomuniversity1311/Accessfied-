import { StyleSheet, View } from 'react-native';
import { useAppTheme, type ColorName } from '@/theme';
import { Icon, type IconName } from './Icon';

export function IconTile({ name, size = 44, muted = false }: { name: IconName; size?: number; muted?: boolean }) {
  const { colors } = useAppTheme();
  const ink: ColorName = muted ? 'ink3' : 'onTint';
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.29), backgroundColor: muted ? colors.sunken : colors.tint }]}>
      <Icon name={name} size={Math.round(size * 0.5)} color={ink} />
    </View>
  );
}

const styles = StyleSheet.create({ tile: { alignItems: 'center', justifyContent: 'center' } });
