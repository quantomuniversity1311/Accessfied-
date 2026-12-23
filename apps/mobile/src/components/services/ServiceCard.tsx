import { StyleSheet, View } from 'react-native';
import { AppText, IconTile, StatusLabel, Touchable } from '@/components/ui';
import { inactiveReason } from '@/hooks/useStudent';
import { radius, softShadow, useAppTheme } from '@/theme';
import type { ServiceView, SessionView } from '@/types';
import { formatDayAndTime, formatSpan } from '@/utils/time';
import { DayStrip } from './DayStrip';

const hours = (session: SessionView) => formatSpan(session.startsAt, session.endsAt);

function Fact({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <View style={wide ? styles.wide : styles.narrow}>
      <AppText variant="caption" color="ink2">
        {label}
      </AppText>
      <AppText variant="rowSmall">{value}</AppText>
    </View>
  );
}

function left(view: ServiceView): string {
  const { current } = view;
  if (!current) return 'Not open';
  if (current.max === undefined) return 'No limit';
  return `${current.remaining ?? Math.max(0, current.max - (current.used ?? 0))} of ${current.max}`;
}

/** Full card for one assigned service. Built from the server's data alone, whatever the service is. */
export function ServiceCard({ view, now, onPress }: { view: ServiceView; now: number; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { name, icon, active, current, next, sessions } = view;
  const line = current ? `${current.name}, ${hours(current)}` : sessions.length ? 'No session right now' : 'No sessions today';
  const upcoming = next ? `${next.name}, ${formatDayAndTime(next.startsAt, now)}` : 'None scheduled';
  return (
    <Touchable onPress={onPress} pressedScale={0.985} accessibilityHint="Opens service details" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <View style={styles.head}>
        <IconTile name={icon} size={46} muted={!active} />
        <View style={styles.fill}>
          <View style={styles.nameRow}>
            <AppText variant="section" numberOfLines={1} style={styles.fill}>
              {name}
            </AppText>
            <StatusLabel kind={active ? 'active' : 'inactive'} />
          </View>
          <AppText variant="support" color="ink2">
            {active ? line : inactiveReason(view)}
          </AppText>
        </View>
      </View>
      {sessions.length ? <DayStrip sessions={sessions} now={active ? now : undefined} decorative /> : null}
      {active ? (
        <View style={styles.facts}>
          <Fact label={view.mode === 'DAILY' ? 'Left today' : 'Left this session'} value={left(view)} />
          <Fact label="Next session" value={upcoming} wide />
        </View>
      ) : null}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, padding: 16, gap: 14, ...softShadow },
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fill: { flex: 1 },
  facts: { flexDirection: 'row', gap: 12 },
  narrow: { width: 118, gap: 2 },
  wide: { flex: 1, gap: 2 },
});
