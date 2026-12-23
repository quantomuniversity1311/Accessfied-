import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, BrandMark, Button, LoadingDots, PassSurface } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { light } from '@/theme';

const SPLASH_MS = 1300;

/** Splash on launch. After that, this route only sends people to the right place. */
export default function Index() {
  const { status, user, splashSeen, finishSplash, restore, signOut } = useAuthStore();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (splashSeen) return;
    const timer = setTimeout(finishSplash, SPLASH_MS);
    return () => clearTimeout(timer);
  }, [splashSeen, finishSplash]);

  if (splashSeen && status !== 'restoring' && status !== 'unreachable') {
    return <Redirect href={!user ? '/login' : user.mustChangePassword ? '/password' : user.role === 'staff' ? '/staff' : '/student'} />;
  }

  return (
    <View testID="splash" style={styles.screen}>
      <StatusBar style="light" />
      <PassSurface style={StyleSheet.absoluteFill} mark={{ size: 760, style: { left: 70, top: -190 } }} />
      <View style={[styles.words, { paddingBottom: insets.bottom + 56 }]}>
        <BrandMark size={76} ink="#FFFFFF" tail={light.live} background={light.pass} />
        <View style={styles.name}>
          <AppText variant="verdict" color="passInk" accessibilityRole="header">
            Quantum University
          </AppText>
          <AppText variant="body" color="passInk2" style={styles.line}>
            One QR code for every campus service.
          </AppText>
        </View>
        {status === 'unreachable' ? (
          <View style={styles.offline}>
            <AppText variant="body" color="passInk">
              Can’t reach the server. Connect to the internet, then try again.
            </AppText>
            <Button label="Try again" onPress={() => void restore()} tone={{ background: '#FFFFFF', ink: light.pass }} />
            <Button label="Log out" onPress={() => void signOut()} tone={{ background: 'transparent', ink: '#FFFFFF', outline: light.passOutline }} />
          </View>
        ) : (
          <LoadingDots color={light.live} size={10} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: light.pass, justifyContent: 'flex-end' },
  words: { paddingHorizontal: 32, gap: 28 },
  name: { gap: 10 },
  line: { fontSize: 18, lineHeight: 26 },
  offline: { gap: 12 },
});
