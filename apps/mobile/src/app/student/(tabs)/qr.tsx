import { useRouter } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { QrStatus } from '@/components/student/QrStatus';
import { AppText, Avatar, Button, Countdown, QrCode, Screen, ToggleRow } from '@/components/ui';
import { useQr } from '@/hooks/useQr';
import { useScreenBrightness } from '@/hooks/useScreenBrightness';
import { useAccount } from '@/hooks/useStudent';
import { usePreferences } from '@/store/preferences';
import { light, qrColors, radius, space, useAppTheme } from '@/theme';

export default function MyQrCode() {
  const router = useRouter();
  const student = useAccount();
  const { colors, isDark } = useAppTheme();
  const { width } = useWindowDimensions();
  const qr = useQr();
  const brighten = usePreferences((state) => state.brightenQr);
  const setPreference = usePreferences((state) => state.set);
  const { supported } = useScreenBrightness(brighten && qr.kind === 'ready');
  const size = Math.min(276, width - space.gutter * 2 - 48);
  const ready = qr.kind === 'ready';

  return (
    <Screen title="My QR code" gap={16}>
      <View style={[styles.person, styles.first]}>
        <Avatar name={student.name} size={64} />
        <View style={styles.fill}>
          <AppText variant="name">{student.name}</AppText>
          <AppText variant="idLarge" color="ink2">
            {student.id}
          </AppText>
        </View>
      </View>

      {/* White in both themes. Without the bright paper, some scanners miss the code. */}
      <View style={[styles.paper, { borderColor: isDark ? qrColors.paper : colors.line }]}>
        {ready ? <QrCode value={qr.token} size={size} /> : <QrStatus view={qr} size={size} onRetry={qr.retry} />}
        <View style={[styles.timer, { width: size }]}>
          <AppText variant="supportStrong" color={light.ink} tabular numberOfLines={1}>
            {!ready ? 'Codes change every few seconds' : qr.secondsLeft === 0 ? 'Getting a new code…' : `New code in ${qr.secondsLeft} s`}
          </AppText>
          <Countdown secondsLeft={ready ? qr.secondsLeft : 0} total={ready ? qr.total : 1} size={size < 250 ? 7 : 9} gap={size < 250 ? 3 : 4} on={light.live} off={light.countdownOff} />
        </View>
      </View>

      <View style={styles.actions}>
        <Button label="Full screen" icon="maximize" disabled={!ready} onPress={() => router.push('/student/qr-full')} />
        <ToggleRow
          icon="sun"
          label="Brighten screen"
          note={supported === false ? 'This device doesn’t allow it.' : undefined}
          value={brighten}
          onChange={(value) => setPreference('brightenQr', value)}
        />
        <AppText variant="caption" color="ink2">
          Show this code at a service counter. Each code lasts under a minute and is replaced automatically. Staff may also check your name and photo.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  first: { marginTop: 8 },
  fill: { flex: 1 },
  paper: { alignItems: 'center', gap: 16, paddingTop: 24, paddingBottom: 18, borderRadius: radius.pass, borderWidth: 1, backgroundColor: qrColors.paper },
  timer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { gap: 4 },
});
