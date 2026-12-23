import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import { ToastHost } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { AppThemeProvider, fontAssets, useAppTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts(fontAssets);
  const ready = loaded || error !== null;
  const restore = useAuthStore((state) => state.restore);

  useEffect(() => {
    void restore();
  }, [restore]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // A font that fails to load falls back to the system face rather than blocking the app.
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppThemeProvider>
          <Navigation />
        </AppThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Navigation() {
  const { colors, isDark } = useAppTheme();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const signedIn = status === 'signedIn' && user !== null;
  const mustChange = signedIn && user.mustChangePassword;
  const role = signedIn && !mustChange ? user.role : null;
  const home = mustChange ? 'password' : role === 'staff' ? 'staff' : role === 'student' ? 'student' : '(auth)';

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.bg);
  }, [colors.bg]);

  const navigationTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, primary: colors.primary, background: colors.bg, card: colors.surface, text: colors.ink, border: colors.line, notification: colors.live } };
  }, [colors, isDark]);

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        {/*
          The account's role, from the server, decides which of these exist, so neither side can open
          the other. A temporary password must be changed before anything else opens.
        */}
        <Stack.Protected guard={!signedIn} redirectTo={home}>
          <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={mustChange} redirectTo={home}>
          <Stack.Screen name="password" options={{ animation: 'fade', gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={role === 'student'} redirectTo={home}>
          <Stack.Screen name="student" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={role === 'staff'} redirectTo={home}>
          <Stack.Screen name="staff" options={{ animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
      <ToastHost />
    </ThemeProvider>
  );
}
