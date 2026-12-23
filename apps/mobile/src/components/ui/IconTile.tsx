import { StyleSheet, View } from 'react-native';
import { serviceAccents, useAppTheme } from '@/theme';
import { Icon, type IconName } from './Icon';

export function IconTile({ name, size = 44, muted = false }: { name: IconName; size?: number; muted?: boolean }) {
  const { colors, isDark } = useAppTheme();
  const accent = name in serviceAccents ? serviceAccents[name as keyof typeof serviceAccents][isDark ? 'dark' : 'light'] : { ink: colors.onTint, tint: colors.tint };
  const { ink, tint } = muted ? { ink: colors.ink3, tint: colors.sunken } : accent;
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.32), backgroundColor: tint }]}>
      <Icon name={name} size={Math.round(size * 0.5)} color={ink} />
    </View>
  );
}

const styles = StyleSheet.create({ tile: { alignItems: 'center', justifyContent: 'center' } });
