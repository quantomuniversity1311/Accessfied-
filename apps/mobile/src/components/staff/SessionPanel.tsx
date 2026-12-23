import { StyleSheet, View } from 'react-native';
import { AppText, Button, PassSurface, StatusMark } from '@/components/ui';
import { dark, qrColors, radius, useAppTheme } from '@/theme';
import type { ServiceView } from '@/types';
import { formatDayAndTime, formatDuration, formatSpan, formatTime } from '@/utils/time';

interface SessionPanelProps {
  service: ServiceView;
  now: number;
  onScan: () => void;
}

/** The counter right now: session, hours, time left, and the button that starts the work. */
export function SessionPanel({ service, now, onScan }: SessionPanelProps) {
  const { colors } = useAppTheme();
  const { current, next } = service;
  const session = current ?? next;
  const open = current !== undefined && service.active;
  const minutes = (ms: number) => ms / 60_000;
  const progress = current ? Math.min(1, Math.max(0, (now - current.startsAt) / Math.max(1, current.endsAt - current.startsAt))) : 0;
  const state = !service.active ? 'Paused' : open ? 'Open now' : next ? 'Not open yet' : 'Closed';
  const remaining = !service.active
    ? 'Scans are refused while the service is paused'
    : open && current
      ? `${formatDuration(minutes(current.endsAt - now))} left`
      : next
        ? next.startsAt - now < 12 * 3_600_000
          ? `Opens in ${formatDuration(minutes(next.startsAt - now))}`
          : `Opens ${formatDayAndTime(next.startsAt, now)}`
        : 'No session scheduled';

  return (
    <PassSurface style={styles.panel} mark={{ size: 300, style: { right: -110, top: -96 } }}>
      <View style={styles.head}>
        <View style={styles.fill}>
          <AppText variant="session" color="passInk" accessibilityRole="header">
            {session?.name ?? service.name}
          </AppText>
          <AppText variant="input" color="passInk2">
            {session ? formatSpan(session.startsAt, session.endsAt) : 'No sessions'}
          </AppText>
        </View>
        <View style={styles.state}>
          <StatusMark kind={open ? 'available' : next && service.active ? 'upcoming' : 'closed'} size={14} colors={{ ...dark, ink2: colors.passInk2, ink3: colors.passInk2 }} />
          <AppText variant="supportStrong" color={open ? '#8FE3B6' : 'passInk2'}>
            {state}
          </AppText>
        </View>
      </View>

      <View accessible accessibilityRole="progressbar" accessibilityLabel={`${session?.name ?? service.name}, ${remaining}`} style={styles.progress}>
        <View style={[styles.track, { backgroundColor: 'rgba(255, 255, 255, 0.18)' }]}>
          <View style={[styles.done, { width: `${progress * 100}%`, backgroundColor: open ? dark.okMark : colors.passOutline }]} />
        </View>
        {open ? <View style={[styles.now, { left: `${progress * 100}%`, backgroundColor: colors.passLive, borderColor: colors.pass }]} /> : null}
      </View>
      <View style={styles.times}>
        <AppText variant="support" color="passInk2" tabular>
          {formatTime(now)} now
        </AppText>
        <AppText variant="support" color="passInk2" tabular style={styles.right}>
          {remaining}
        </AppText>
      </View>

      <Button large label="Start scanning" icon="scan" onPress={onScan} tone={{ background: qrColors.paper, ink: dark.onPrimary }} style={styles.button} />
    </PassSurface>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.pass, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 18 },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  fill: { flex: 1, gap: 2 },
  state: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 9 },
  progress: { height: 22, justifyContent: 'center', marginTop: 16 },
  track: { height: 14, borderRadius: 7, overflow: 'hidden' },
  done: { height: 14 },
  now: { position: 'absolute', top: -2, width: 7, height: 26, marginLeft: -3.5, borderRadius: 4, borderWidth: 2 },
  times: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  right: { flexShrink: 1, textAlign: 'right' },
  button: { marginTop: 18, borderRadius: 18, minHeight: 64 },
});
