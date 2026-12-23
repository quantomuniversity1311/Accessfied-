import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText, Button, PassSurface, QrCode, Touchable } from '@/components/ui';
import { useQr } from '@/hooks/useQr';
import { QrStatus } from './QrStatus';
import { floatShadow, MAX_CONTENT_WIDTH, qrColors, radius, space, useAppTheme } from '@/theme';

/** The digital ID on the home screen. The code is large enough to scan from here. */
export function PassCard({ onOpen }: { onOpen: () => void }) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const qr = useQr();
  const content = Math.min(width, MAX_CONTENT_WIDTH) - space.gutter * 2;
  const paper = Math.min(180, Math.round((content - 48) * 0.596));
  const side = content - 48 - paper;
  return (
    <View style={styles.lift}>
      <PassSurface style={styles.card} mark={{ size: 260, style: { right: -92, top: -70 } }}>
        {qr.status === 'ready' ? (
          <Touchable onPress={onOpen} accessibilityLabel="Your QR code. Open full screen" style={[styles.paper, { width: paper, height: paper }]}>
            <QrCode value={qr.token} size={paper - 28} />
          </Touchable>
        ) : (
          <View style={[styles.paper, { width: paper, height: paper }]}>
            <QrStatus view={qr} size={paper - 12} onRetry={qr.retry} />
          </View>
        )}
        <View style={styles.side}>
          <View style={styles.title}>
            <AppText variant="button" color="passInk" maxFontSizeMultiplier={1.1} style={styles.tight}>
              Quantum University
            </AppText>
            <AppText variant="caption" color="passInk2" maxFontSizeMultiplier={1.1}>
              Digital ID
            </AppText>
          </View>
          <AppText variant="caption" color="passInk2" maxFontSizeMultiplier={1.1}>
            {qr.status === 'ready' ? 'Your personal code' : 'No code yet'}
          </AppText>
          <Button disabled={qr.status !== 'ready'} label="Full screen" icon={side > 116 ? 'maximize' : undefined} onPress={onOpen} tone={{ background: 'rgba(255, 255, 255, 0.14)', ink: colors.passInk }} style={styles.button} compact />
        </View>
      </PassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  lift: { borderRadius: radius.pass, ...floatShadow },
  card: { borderRadius: radius.pass, padding: 16, flexDirection: 'row', gap: 16 },
  paper: { borderRadius: 18, backgroundColor: qrColors.paper, alignItems: 'center', justifyContent: 'center' },
  side: { flex: 1, minWidth: 0, justifyContent: 'space-between', gap: 8 },
  title: { gap: 3 },
  tight: { lineHeight: 21 },
  button: { minHeight: 46, borderRadius: 14, paddingHorizontal: 6, gap: 8 },
});
