import { Stack } from 'expo-router';
import { useAppTheme } from '@/theme';

export const unstable_settings = { anchor: '(tabs)' };

export default function StudentLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="qr-full" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
    </Stack>
  );
}
