import { useRouter } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { QrStatus } from '@/components/student/QrStatus';
import { AppText, Avatar, Button, Enter, PassSurface, QrCode, Screen, ToggleRow } from '@/components/ui';
import { useQr } from '@/hooks/useQr';
import { useScreenBrightness } from '@/hooks/useScreenBrightness';
import { useAccount } from '@/hooks/useStudent';
import { usePreferences } from '@/store/preferences';
import { floatShadow, qrColors, radius, space } from '@/theme';

export default function MyQrCode() {
  const router = useRouter();
  const student = useAccount();
  const { width } = useWindowDimensions();
  const qr = useQr();
  const brighten = usePreferences((state) => state.brightenQr);
  const setPreference = usePreferences((state) => state.set);
  const { supported } = useScreenBrightness(brighten && qr.status === 'ready');
  const size = Math.min(276, width - space.gutter * 2 - 72);
  const ready = qr.status === 'ready';

  return (
    <Screen title="My QR code" gap={16}>
      <Enter>
        <View style={styles.lift}>
          <PassSurface style={styles.pass} mark={{ size: 340, style: { right: -120, top: -110 } }}>
            <View style={styles.person}>
              <Avatar name={student.name} size={54} />
              <View style={styles.fill}>
                <AppText variant="name" color="passInk">
                  {student.name}
                </AppText>
                <AppText variant="id" color="passInk2">
                  {student.id}
                </AppText>
              </View>
            </View>

            {/* White in both themes. Without the bright paper, some scanners miss the code. */}
            <View style={styles.paper}>{ready ? <QrCode value={qr.token} size={size} /> : <QrStatus view={qr} size={size} onRetry={qr.retry} />}</View>
            <AppText variant="supportStrong" color="passInk" align="center">
              Your personal code. It stays the same.
            </AppText>
          </PassSurface>
        </View>
      </Enter>

      <View style={styles.actions}>
        <Button label="Full screen" icon="maximize" disabled={!ready} onPress={() => router.push('/student/qr-full')} />
        <ToggleRow icon="sun" label="Brighten screen" note={supported === false ? 'This device doesn’t allow it.' : undefined} value={brighten} onChange={(value) => setPreference('brightenQr', value)} />
        <AppText variant="caption" color="ink2">
          Show this code at a service counter. Don’t share it: anyone who has a picture of it could use your services. If that happens, ask the administration office for a new code.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  lift: { marginTop: 10, borderRadius: radius.pass, ...floatShadow },
  pass: { borderRadius: radius.pass, padding: 18, gap: 16 },
  fill: { flex: 1 },
  paper: { alignItems: 'center', paddingVertical: 20, borderRadius: 22, backgroundColor: qrColors.paper },
  actions: { gap: 4 },
});
