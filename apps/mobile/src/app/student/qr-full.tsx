import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Avatar, Button, Countdown, QrCode } from '@/components/ui';
import { useAwake } from '@/hooks/useAwake';
import { QrStatus } from '@/components/student/QrStatus';
import { useQr } from '@/hooks/useQr';
import { useScreenBrightness } from '@/hooks/useScreenBrightness';
import { useAccount } from '@/hooks/useStudent';
import { usePreferences } from '@/store/preferences';
import { light, qrColors } from '@/theme';

/** Nothing but the code, at the largest size that fits. White in both themes. */
export default function FullScreenQr() {
  useAwake();
  const router = useRouter();
  const student = useAccount();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const qr = useQr();
  const ready = qr.kind === 'ready';
  useScreenBrightness(usePreferences((state) => state.brightenQr) && ready);
  const size = Math.min(width - 48, height - insets.top - insets.bottom - 340, 480);
  const cell = size / 21;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar style="dark" />
      <View style={styles.person}>
        <Avatar name={student.name} size={68} />
        <View style={styles.fill}>
          <AppText variant="person" color={light.ink} accessibilityRole="header">
            {student.name}
          </AppText>
          <AppText variant="idVerdict" color={light.ink2}>
            {student.id}
          </AppText>
        </View>
      </View>
      <View style={styles.center}>
        {ready ? <QrCode value={qr.token} size={size} /> : <QrStatus view={qr} size={size} onRetry={qr.retry} />}
        <View style={styles.timer}>
          <Countdown secondsLeft={ready ? qr.secondsLeft : 0} total={ready ? qr.total : 1} size={Math.min(16, cell)} gap={Math.min(8, cell / 2)} on={light.live} off={light.countdownOff} />
          <AppText variant="fact" color={light.ink} tabular>
            {!ready ? ' ' : qr.secondsLeft === 0 ? 'Getting a new code…' : `New code in ${qr.secondsLeft} s`}
          </AppText>
        </View>
      </View>
      <Button label="Close" icon="close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/student/qr'))} tone={{ background: qrColors.paper, ink: light.ink, outline: light.outline }} style={styles.close} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', paddingHorizontal: 24, backgroundColor: qrColors.paper },
  person: { width: '100%', maxWidth: 480, flexDirection: 'row', alignItems: 'center', gap: 14 },
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  timer: { alignItems: 'center', gap: 12 },
  close: { width: '100%', maxWidth: 480 },
});
