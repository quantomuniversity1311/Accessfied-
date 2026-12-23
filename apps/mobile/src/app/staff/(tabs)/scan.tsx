import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Linking, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMyScans } from '@/api/hooks';
import { Corners, ScanFrame, Scrim } from '@/components/scans/ScanFrame';
import { VerdictView } from '@/components/scans/VerdictView';
import { AppText, Avatar, Button, Icon, LoadingDots, StatusMark, Touchable, type IconName } from '@/components/ui';
import { useCounter } from '@/hooks/useCounter';
import { useNow } from '@/hooks/useNow';
import { useScanFeedback } from '@/hooks/useScanFeedback';
import { useScanner } from '@/hooks/useScanner';
import { prepareQrDecoder } from '@/platform/qrDecoder';
import { usePreferences } from '@/store/preferences';
import { dark, MAX_CONTENT_WIDTH, scannerColors, space } from '@/theme';
import { campusDate, formatDayAndTime, formatSpan, formatTime } from '@/utils/time';

const HEADER = 62;
const HINT = 58;
/** Browsers expose no torch control through expo-camera. */
const TORCH = Platform.OS !== 'web';

prepareQrDecoder();

/**
 * The counter's working screen. The result is drawn over the scanner instead of on a new
 * route, so the camera stays warm and the next student can be scanned at once.
 * The camera is asked for only here, and only when the staff member taps Allow.
 */
export default function Scanner() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const now = useNow();
  const { service, query } = useCounter();
  const giveFeedback = useScanFeedback();
  const [permission, requestPermission] = useCameraPermissions();
  const autoReturn = usePreferences((state) => state.autoReturn);
  const { phase, onCode, retry, next } = useScanner();
  const last = useMyScans({ from: campusDate(now), serviceId: service?.id, limit: 1 }, service !== undefined).scans[0];

  const [area, setArea] = useState({ width: 0, height: 0 });
  const [panelHeight, setPanelHeight] = useState(0);
  const [torch, setTorch] = useState(false);

  const result = phase.name === 'result' ? phase.result : null;
  const checking = phase.name === 'submitting';
  const cameraReady = permission?.granted === true;

  const close = useCallback(() => {
    setTorch(false);
    router.navigate('/staff');
  }, [router]);

  // Feedback once per verdict.
  useEffect(() => {
    if (result) giveFeedback(result);
  }, [result, giveFeedback]);

  // Android's back button leaves the result first, then the scanner. Never during a request.
  useEffect(() => {
    if (!focused) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (checking) return true;
      if (result) next();
      else close();
      return true;
    });
    return () => subscription.remove();
  }, [focused, result, checking, next, close]);

  const onCameraCode = ({ data }: BarcodeScanningResult) => {
    if (service) onCode(data, { id: service.id, name: service.name });
  };

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setArea({ width, height });
  };

  if (!service) {
    return (
      <View testID="scanner" style={[styles.screen, styles.noticePage, { paddingTop: insets.top + 24 }]}>
        <View style={styles.notice}>
          <Icon name="ban" size={52} color={scannerColors.ink} strokeWidth={1.8} />
          <AppText variant="person" color={scannerColors.ink} align="center" accessibilityRole="header">
            {query.isPending ? 'Loading your services' : 'No service to scan for'}
          </AppText>
          {query.isPending ? null : (
            <AppText color={scannerColors.ink2} align="center">
              You aren’t assigned to a service right now.
            </AppText>
          )}
        </View>
        <Button label="Back" onPress={close} tone={{ background: scannerColors.ink, ink: dark.onPrimary }} />
      </View>
    );
  }

  const top = insets.top + HEADER;
  const room = area.height - top - panelHeight - HINT;
  const size = Math.max(150, Math.min(276, area.width - 96, room - 24));
  const frame = { x: (area.width - size) / 2, y: top + Math.max(12, (room - size) / 2), size };
  const measured = area.height > 0 && panelHeight > 0;

  const { current, next: upcoming } = service;
  const line = !service.active
    ? 'Paused: every scan is refused'
    : current
      ? `${current.name}, ${formatSpan(current.startsAt, current.endsAt)}`
      : upcoming
        ? `Closed. ${upcoming.name} opens ${formatDayAndTime(upcoming.startsAt, now).replace('Today, ', 'at ')}`
        : 'Closed. No session scheduled';

  return (
    <View testID="scanner" onLayout={onLayout} style={styles.screen}>
      {focused ? <StatusBar style={result?.outcome === 'unknown' ? 'dark' : 'light'} /> : null}

      {/* While a result is up, screen readers should not wander into the scanner behind it. */}
      <View style={StyleSheet.absoluteFill} aria-hidden={result !== null}>
        {cameraReady && focused ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            // Only lit while this screen is in front.
            enableTorch={TORCH && torch && focused}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            // Blocked while a request is in flight or a result is up.
            onBarcodeScanned={phase.name === 'ready' ? onCameraCode : undefined}
          />
        ) : null}
        {measured && cameraReady ? <Scrim width={area.width} height={area.height} frame={frame} /> : null}

        <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
          <RoundButton icon="close" label="Close scanner" disabled={checking} onPress={close} />
          <View style={styles.title}>
            <AppText variant="name" color={scannerColors.ink} accessibilityRole="header" numberOfLines={1}>
              {service.name}
            </AppText>
            <AppText variant="support" color={scannerColors.ink2} tabular numberOfLines={1} adjustsFontSizeToFit>
              {line}
            </AppText>
          </View>
          {TORCH ? (
            <RoundButton icon="flashlight" label={torch ? 'Turn flashlight off' : 'Turn flashlight on'} on={torch} disabled={!cameraReady} onPress={() => setTorch((value) => !value)} />
          ) : (
            <View style={styles.round} />
          )}
        </View>

        {cameraReady ? (
          <>
            {measured ? (
              <View style={[styles.frame, { left: frame.x, top: frame.y }]}>
                <ScanFrame size={size} active={phase.name === 'ready'} />
              </View>
            ) : null}
            {measured ? (
              <View style={[styles.hint, { top: frame.y + size + 18 }]}>
                {checking ? <LoadingDots color={scannerColors.live} size={9} /> : null}
                <AppText variant="button" color={scannerColors.ink} align="center" maxFontSizeMultiplier={1.2}>
                  {checking ? 'Checking' : 'Hold the student’s code in the frame'}
                </AppText>
              </View>
            ) : null}

            <View onLayout={(event) => setPanelHeight(event.nativeEvent.layout.height)} style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 12) + 10 }]}>
              <View style={styles.panelInner}>
                <View style={styles.last}>
                  {last ? (
                    <>
                      {last.studentName ? <Avatar name={last.studentName} size={44} /> : <View style={styles.unknownCode}><Icon name="qr" size={22} color={scannerColors.ink2} /></View>}
                      <View style={styles.fill}>
                        <AppText variant="caption" color={scannerColors.ink2}>
                          Last scan
                        </AppText>
                        <AppText variant="row" color={scannerColors.ink} numberOfLines={1}>
                          {last.studentName ?? 'Unrecognised code'}
                        </AppText>
                      </View>
                      <StatusMark kind={last.granted ? 'granted' : 'denied'} colors={dark} />
                      <AppText variant="supportStrong" color={last.granted ? dark.ok : dark.no} tabular>
                        {last.granted ? 'Granted' : 'Denied'}
                        {area.width < 360 ? '' : `, ${formatTime(last.at)}`}
                      </AppText>
                    </>
                  ) : (
                    <AppText variant="support" color={scannerColors.ink2}>
                      No scans yet today.
                    </AppText>
                  )}
                </View>
              </View>
            </View>
          </>
        ) : (
          <PermissionNotice waiting={permission === null} canAsk={permission?.canAskAgain ?? true} onAsk={() => void requestPermission()} />
        )}
      </View>

      {result ? <VerdictView result={result} onNext={next} onRetry={retry} autoReturn={autoReturn} /> : null}
    </View>
  );
}

function RoundButton({ icon, label, onPress, on = false, disabled = false }: { icon: IconName; label: string; onPress: () => void; on?: boolean; disabled?: boolean }) {
  return (
    <Touchable onPress={onPress} disabled={disabled} accessibilityLabel={label} accessibilityState={{ disabled }} style={[styles.round, styles.control, on && styles.roundOn, disabled && styles.dim]}>
      <Icon name={icon} size={23} color={on ? dark.onPrimary : scannerColors.ink} strokeWidth={2.1} />
    </Touchable>
  );
}

interface PermissionNoticeProps {
  /** The device hasn't said yet whether the camera is allowed. */
  waiting: boolean;
  canAsk: boolean;
  onAsk: () => void;
}

function PermissionNotice({ waiting, canAsk, onAsk }: PermissionNoticeProps) {
  const insets = useSafeAreaInsets();
  if (waiting) {
    return (
      <View style={styles.notice}>
        <LoadingDots color={scannerColors.ink} size={12} />
      </View>
    );
  }
  const web = Platform.OS === 'web';
  return (
    <View testID="camera-permission" style={[styles.noticePage, { paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.notice}>
        <View style={styles.noticeSign}>
          <Corners size={148} />
          <Icon name="cameraOff" size={52} color={scannerColors.ink} strokeWidth={1.8} />
        </View>
        <View style={styles.noticeWords}>
          <AppText variant="person" color={scannerColors.ink} align="center" accessibilityRole="header">
            {canAsk ? 'Allow the camera' : 'Camera access is off'}
          </AppText>
          <AppText color={scannerColors.ink2} align="center">
            {canAsk
              ? 'The scanner needs the camera to read student codes.'
              : web
                ? 'The scanner needs the camera to read student codes. Allow it in your browser’s site settings, then reload.'
                : 'The scanner needs the camera to read student codes. Turn it on in Settings.'}
          </AppText>
        </View>
      </View>
      <View style={styles.noticeButtons}>
        {canAsk || !web ? (
          <Button label={canAsk ? 'Allow camera' : 'Open Settings'} onPress={canAsk ? onAsk : () => void Linking.openSettings()} tone={{ background: scannerColors.ink, ink: dark.onPrimary }} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: scannerColors.bg, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.gutter },
  title: { flex: 1, minWidth: 0, alignItems: 'center' },
  round: { width: 50, height: 50 },
  control: { borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: scannerColors.control },
  roundOn: { backgroundColor: scannerColors.ink },
  dim: { opacity: 0.4 },
  frame: { position: 'absolute', pointerEvents: 'none' },
  hint: { position: 'absolute', pointerEvents: 'none', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 18, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: scannerColors.panel },
  panelInner: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: space.gutter, gap: 12 },
  last: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  fill: { flex: 1, minWidth: 0 },
  unknownCode: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: scannerColors.control },
  notice: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  noticePage: { flex: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: space.gutter },
  noticeSign: { width: 148, height: 148, alignItems: 'center', justifyContent: 'center' },
  noticeWords: { gap: 10, paddingHorizontal: 16 },
  noticeButtons: { gap: 10 },
});
