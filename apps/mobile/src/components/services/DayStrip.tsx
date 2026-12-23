import { StyleSheet, View, type DimensionValue } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { statusWords } from '@/components/ui/Status';
import { useAppTheme, type Colors } from '@/theme';
import type { SessionStatus, SessionView } from '@/types';
import { formatSpan, minuteOfDay, startOfDay } from '@/utils/time';

/** The strip runs from 5 AM to 11 PM. */
const FROM = 5 * 60;
const TO = 23 * 60;
const percent = (minute: number): DimensionValue => `${(Math.min(1, Math.max(0, (minute - FROM) / (TO - FROM))) * 100).toFixed(2)}%` as DimensionValue;

function fill(status: SessionStatus, colors: Colors) {
  switch (status) {
    case 'available':
      return { backgroundColor: colors.okMark };
    case 'used':
      return { backgroundColor: colors.stripUsed };
    case 'upcoming':
      return { backgroundColor: colors.stripNext, borderWidth: 1.5, borderColor: colors.stripNextLine };
    case 'closed':
      return { backgroundColor: colors.lineStrong };
    case 'inactive':
      return { backgroundColor: colors.line, borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: colors.lineStrong };
  }
}

interface DayStripProps {
  sessions: SessionView[];
  /** Leave out to hide the now line, as on an inactive service. */
  now?: number;
  height?: number;
  /** Prints the hours under the strip. */
  hours?: boolean;
  /** Hides it from screen readers where the text beside it already says the same. */
  decorative?: boolean;
}

/** A service's whole day on one line: used, open and upcoming sessions, and where now falls. */
export function DayStrip({ sessions, now, height = 14, hours = false, decorative = false }: DayStripProps) {
  const { colors } = useAppTheme();
  const label = sessions.map((session) => `${session.name}, ${formatSpan(session.startsAt, session.endsAt)}, ${statusWords[session.status].toLowerCase()}`).join('. ');
  // Minutes from campus midnight of the day shown; a session from last night starts at 0.
  const day = startOfDay(now ?? sessions[sessions.length - 1]?.startsAt ?? 0);
  const minutesOf = (at: number) => Math.round((at - day) / 60_000);
  return (
    <View {...(decorative ? { 'aria-hidden': true } : { accessible: true, accessibilityRole: 'image', accessibilityLabel: label })}>
      <View style={{ height: height + 10 }}>
        <View style={[styles.rail, { top: 4 + height / 2, backgroundColor: colors.line }]} />
        {sessions.map((session) => {
          const start = Math.max(FROM, minutesOf(session.startsAt));
          const end = Math.min(TO, minutesOf(session.endsAt));
          if (end <= start) return null;
          return (
            <View key={session.id} style={[styles.slot, { height, left: percent(start), width: percent(FROM + end - start) }]}>
              <View style={[styles.block, fill(session.status, colors)]} />
            </View>
          );
        })}
        {now === undefined ? null : <View style={[styles.now, { height: height + 14, left: percent(minuteOfDay(now)), backgroundColor: colors.live, borderColor: colors.surface }]} />}
      </View>
      {hours ? (
        <View style={styles.hours}>
          {['5 AM', '11 AM', '5 PM', '11 PM'].map((hour) => (
            <AppText key={hour} variant="tab" color="ink3">
              {hour}
            </AppText>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { position: 'absolute', left: 0, right: 0, height: 2, borderRadius: 1 },
  slot: { position: 'absolute', top: 5, paddingRight: 2 },
  block: { flex: 1, borderRadius: 4.5 },
  now: { position: 'absolute', top: -2, width: 7, marginLeft: -3.5, borderWidth: 2, borderRadius: 4 },
  hours: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
});
