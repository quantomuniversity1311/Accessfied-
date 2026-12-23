import { StyleSheet, View } from 'react-native';
import { AppText, StatusLabel } from '@/components/ui';
import { usageText } from '@/hooks/useStudent';
import type { SessionView } from '@/types';
import { formatSpan } from '@/utils/time';

/** One session of a service: hours, state, and how much of the limit is used. */
export function SessionRow({ session, showUsage = true }: { session: SessionView; showUsage?: boolean }) {
  return (
    <View accessible style={styles.row}>
      <View style={styles.fill}>
        <AppText variant="row">{session.name}</AppText>
        <AppText variant="support" color="ink2">
          {formatSpan(session.startsAt, session.endsAt)}
        </AppText>
      </View>
      <View style={styles.side}>
        <StatusLabel kind={session.status} large />
        {showUsage ? (
          <AppText variant="caption" color="ink2">
            {usageText(session)}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  fill: { flex: 1, gap: 2 },
  side: { alignItems: 'flex-end', gap: 2 },
});
