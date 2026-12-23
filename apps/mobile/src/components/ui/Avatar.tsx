import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { useAppTheme } from '@/theme';
import { AppText } from './AppText';

/** ID photo in a rounded square, or initials when there is no photo. */
export function Avatar({ name, photo, size = 44 }: { name: string; photo?: ImageSourcePropType; size?: number }) {
  const { colors } = useAppTheme();
  const shape = { width: size, height: size, borderRadius: Math.round(size * 0.29) };
  if (photo) return <Image source={photo} accessibilityLabel={`Photo of ${name}`} style={shape} />;
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('');
  return (
    <View accessible={false} style={[styles.initials, shape, { backgroundColor: colors.tint }]}>
      <AppText variant="tile" color="onTint" maxFontSizeMultiplier={1} style={{ fontSize: Math.max(13, size * 0.35) }}>
        {initials}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({ initials: { alignItems: 'center', justifyContent: 'center' } });
