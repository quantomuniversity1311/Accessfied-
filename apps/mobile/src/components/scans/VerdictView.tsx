import { useEffect, useEffectEvent } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { AppText, Avatar, Button, Icon, LoadingDots, type IconName } from '@/components/ui';
import { AUTO_RETURN_MS } from '@/config';
import { useScanPhoto } from '@/hooks/useScanPhoto';
import { light, MAX_CONTENT_WIDTH, space, verdictColors } from '@/theme';
import type { Outcome, VerificationResult } from '@/types';
import { formatDayAndTime, formatTime } from '@/utils/time';

const symbols: Record<Outcome, string> = {
  granted: 'M21.5 33l7.5 7.5L43 25.5',
  denied: 'M23 23l18 18M41 23L23 41',
  unknown: 'M32 20v14M32 44v.01',
};

const reasonIcons: Record<string, IconName> = {
  OK: 'check',
  QR_EXPIRED: 'timerOff',
  QR_REVOKED: 'timerOff',
  QR_INVALID: 'qr',
  STUDENT_INACTIVE: 'userX',
  SERVICE_NOT_ASSIGNED: 'ban',
  SERVICE_DISABLED: 'ban',
  SESSION_CLOSED: 'lock',
  LIMIT_REACHED: 'repeat',
  SCHEDULE_UNAVAILABLE: 'calendar',
};

/** One ring that opens out as the verdict lands, then is gone. Decoration only. */
function Ripple({ color, size }: { color: string; size: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(1, { duration: 620, easing: Easing.out(Easing.cubic) }));
  }, [progress]);
  const animated = useAnimatedStyle(() => ({ opacity: 0.4 * (1 - progress.get()), transform: [{ scale: 0.9 + progress.get() * 0.7 }] }));
  return <Animated.View aria-hidden style={[styles.ripple, { borderColor: color, borderRadius: size * 0.34 }, animated]} />;
}

function VerdictSign({ outcome, size }: { outcome: Outcome; size: number }) {
  const { ink } = verdictColors[outcome];
  return (
    <View>
      <Ripple color={ink} size={size} />
      <Animated.View entering={ZoomIn.duration(180)}>
        <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
          <Rect x={6} y={6} width={52} height={52} rx={16} fill="none" stroke={ink} strokeWidth={6} />
          <G fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
            <Path d={symbols[outcome]} />
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View accessible style={styles.fact}>
      <AppText variant="caption" color={light.ink2} maxFontSizeMultiplier={1.2}>
        {label}
      </AppText>
      <AppText variant="fact" color={light.ink} tabular maxFontSizeMultiplier={1.2}>
        {value}
      </AppText>
    </View>
  );
}

function AutoReturnBar({ color, onDone }: { color: string; onDone: () => void }) {
  const progress = useSharedValue(0);
  const done = useEffectEvent(onDone);
  useEffect(() => {
    progress.set(withTiming(1, { duration: AUTO_RETURN_MS, easing: Easing.linear }));
    const timer = setTimeout(done, AUTO_RETURN_MS);
    return () => clearTimeout(timer);
  }, [progress]);
  const animated = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.bar, { backgroundColor: color }, animated]} />
    </View>
  );
}

function usageWords(result: VerificationResult): string | undefined {
  const usage = result.usage;
  if (!usage) return undefined;
  return usage.max === undefined ? `${usage.used} used, no limit` : `${usage.used} of ${usage.max} used`;
}

interface VerdictViewProps {
  result: VerificationResult;
  /** SCAN_NEXT. */
  onNext: () => void;
  /** UNKNOWN only: send the same request again. */
  onRetry: () => void;
  /** A retry is on its way. */
  retrying?: boolean;
  /** Goes back to the scanner without a tap. Applies to granted scans only. */
  autoReturn?: boolean;
}

/**
 * Full-screen answer to one scan. Colour, symbol and two words carry the verdict from
 * across a counter; the reason and the student come next. Amber means no decision: never entry.
 */
export function VerdictView({ result, onNext, onRetry, retrying = false, autoReturn = false }: VerdictViewProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { outcome, reasonCode, headline, reason, student, serviceName, sessionName, at, replayed, decided } = result;
  const palette = verdictColors[outcome];
  const compact = height < 720;
  const photoSize = height < 620 ? 64 : compact ? 80 : 104;
  const photo = useScanPhoto(result.scanId, student?.hasPhoto === true);
  const usage = usageWords(result);
  const retryable = !decided;
  const lastUse = reasonCode === 'LIMIT_REACHED' && result.lastGrantedAt ? `Last used ${formatDayAndTime(result.lastGrantedAt, at)}.` : undefined;
  const nextSession = reasonCode === 'SESSION_CLOSED' && result.nextSession ? `Next: ${result.nextSession.name}, ${formatDayAndTime(result.nextSession.startsAt, at)}.` : undefined;

  return (
    <View testID={`verdict-${outcome}`} accessibilityLiveRegion="assertive" style={[StyleSheet.absoluteFill, { backgroundColor: palette.bg }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.page, { paddingTop: insets.top + (compact ? 8 : 16) }]} bounces={false}>
        <View style={[styles.verdict, compact && styles.verdictCompact]}>
          <VerdictSign outcome={outcome} size={height < 620 ? 64 : compact ? 84 : outcome === 'granted' ? 148 : 112} />
          <AppText variant="verdict" color={palette.ink} align="center" accessibilityRole="header" adjustsFontSizeToFit numberOfLines={2} maxFontSizeMultiplier={1} style={width < 350 && styles.headlineSmall}>
            {headline}
          </AppText>
          {replayed ? (
            <View style={[styles.replay, { borderColor: palette.ink }]}>
              <AppText variant="supportStrong" color={palette.ink}>
                Repeated request: this is the earlier result, not a new entry
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={[styles.reason, { backgroundColor: palette.deep }]}>
          <Icon name={outcome === 'unknown' && !reasonCode ? 'wifiOff' : (reasonIcons[reasonCode ?? ''] ?? 'alert')} size={28} color={palette.ink} strokeWidth={2.1} />
          <AppText variant="reason" color={palette.ink} style={styles.fill}>
            {[reason, lastUse, nextSession].filter(Boolean).join(' ')}
          </AppText>
        </View>

        <View style={styles.panel}>
          {student ? (
            <View style={styles.student}>
              <Avatar name={student.name} photo={photo ? { uri: photo } : undefined} size={photoSize} />
              <View style={styles.fill}>
                <AppText variant={compact ? 'message' : 'person'} color={light.ink} maxFontSizeMultiplier={1.2}>
                  {student.name}
                </AppText>
                <AppText variant="idVerdict" color={light.ink2} maxFontSizeMultiplier={1.2}>
                  {student.id}
                </AppText>
              </View>
            </View>
          ) : (
            <View style={styles.student}>
              <View style={styles.nobody}>
                <Icon name="profile" size={28} color={light.ink2} />
              </View>
              <AppText variant="name" color={light.ink} style={styles.fill}>
                {retryable ? 'Not checked yet' : 'Identity not shown'}
              </AppText>
            </View>
          )}
          <View style={styles.facts}>
            <Fact label="Service" value={serviceName} />
            <Fact label="Session" value={sessionName ?? '—'} />
            <Fact label={retryable ? 'Tried at' : 'Scanned at'} value={formatTime(at, true)} />
            {usage ? <Fact label="Usage" value={usage} /> : null}
          </View>
        </View>
      </ScrollView>

      {/* Outside the scroll view: on a short phone the next scan must not need a swipe. */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        {retryable ? (
          <>
            <Button large label={retrying ? 'Checking' : 'Retry this scan'} icon="refresh" loading={retrying} onPress={onRetry} tone={{ background: palette.button, ink: palette.onButton }} />
            <Button label="Cancel, scan again" onPress={onNext} disabled={retrying} tone={{ background: 'transparent', ink: palette.ink, outline: palette.ink }} />
          </>
        ) : (
          <Button large label="Scan next" icon="scan" onPress={onNext} tone={{ background: palette.button, ink: palette.onButton }} />
        )}
        {retrying ? <LoadingDots color={palette.ink} size={8} /> : null}
        {autoReturn && outcome === 'granted' && !replayed ? <AutoReturnBar color={palette.ink} onDone={onNext} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  page: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: space.gutter, paddingBottom: 10, gap: 10 },
  footer: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: space.gutter, gap: 10, alignItems: 'stretch' },
  verdict: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 20 },
  verdictCompact: { gap: 8, paddingVertical: 8 },
  ripple: { ...StyleSheet.absoluteFill, borderWidth: 4 },
  headlineSmall: { fontSize: 37, lineHeight: 41 },
  replay: { borderWidth: 2, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8 },
  reason: { minHeight: 66, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 18, paddingVertical: 12 },
  fill: { flex: 1, minWidth: 0 },
  panel: { borderRadius: 28, padding: 18, backgroundColor: light.surface },
  student: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  nobody: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: light.sunken },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: light.line },
  fact: { width: '50%', paddingRight: 8 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(255, 255, 255, 0.28)' },
  bar: { height: 4, borderRadius: 2 },
});
