import { Stack } from 'expo-router';
import { useAppTheme } from '@/theme';

export const unstable_settings = { anchor: '(tabs)' };

export default function StaffLayout() {
  const { colors } = useAppTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
