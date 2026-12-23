import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { iconFor } from '@/api/mappers';
import { AppText, Avatar, IconTile, StatusLabel } from '@/components/ui';
import type { ScanRecord } from '@/types';
import { formatTime } from '@/utils/time';

interface ScanRowProps {
  scan: ScanRecord;
  /**
   * student: their own log, led by the service.
   * staff: who came to the counter, with ID and service.
   * brief: staff home, where the service is already known.
   */
  view: 'student' | 'staff' | 'brief';
}

/** One line of a scan log. Status and time share the right edge so the eye can run down it. */
export const ScanRow = memo(function ScanRow({ scan, view }: ScanRowProps) {
  const time = formatTime(scan.at);
  const who = scan.studentName ?? 'Unrecognised code';
  const title = view === 'student' ? (scan.sessionName ?? scan.serviceName) : who;
  const under = view === 'student' ? scan.serviceName : view === 'staff' ? [scan.serviceName, scan.sessionName].filter(Boolean).join(', ') : scan.sessionName;
  return (
    <View
      accessible
      accessibilityLabel={[title, view !== 'student' ? scan.studentId : null, under, scan.granted ? 'granted' : 'denied', scan.reasonText, time].filter(Boolean).join(', ')}
      style={styles.row}>
      {view === 'student' ? <IconTile name={iconFor(scan.serviceName)} size={44} /> : scan.studentName ? <Avatar name={who} size={44} /> : <IconTile name="qr" size={44} muted />}
      <View style={styles.fill}>
        <AppText variant="row" numberOfLines={2}>
          {title}
        </AppText>
        {view === 'staff' ? (
          <AppText variant="id" color="ink2">
            {scan.studentId ?? 'No ID'}
          </AppText>
        ) : null}
        {under ? (
          <AppText variant="support" color="ink2">
            {under}
          </AppText>
        ) : null}
        {scan.reasonText ? (
          <AppText variant="supportStrong" color="no">
            {scan.reasonText}
          </AppText>
        ) : null}
      </View>
      <View style={styles.side}>
        <StatusLabel kind={scan.granted ? 'granted' : 'denied'} />
        <AppText variant="support" color="ink2" tabular>
          {time}
        </AppText>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingVertical: 13 },
  fill: { flex: 1, minWidth: 0, gap: 1 },
  side: { alignItems: 'flex-end', gap: 2 },
});
