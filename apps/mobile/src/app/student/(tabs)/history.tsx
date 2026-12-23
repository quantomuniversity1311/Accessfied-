import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useMyScans, useResource } from '@/api/hooks';
import { LogError, LogSkeleton } from '@/components/scans/LogStates';
import { ScanLog } from '@/components/scans/ScanLog';
import { Banner, ChipRow, Message, PageTitle, Segmented, type Option } from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { useServiceViews } from '@/hooks/useStudent';
import { campusDate, DAY, formatTime } from '@/utils/time';

type Period = '1' | '7' | '30';
const periods: Option<Period>[] = [
  { value: '1', label: 'Today' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
];
const periodText: Record<Period, string> = { '1': 'today', '7': 'in the last 7 days', '30': 'in the last 30 days' };

export default function StudentHistory() {
  const router = useRouter();
  // The service filter lives in the route, so "See all" on a service can open it already set.
  const { service = 'all' } = useLocalSearchParams<{ service?: string }>();
  const [period, setPeriod] = useState<Period>('7');
  const now = useNow();
  const { views } = useServiceViews();
  const from = campusDate(now - (Number(period) - 1) * DAY);
  const scans = useMyScans({ from, serviceId: service === 'all' ? undefined : service });
  const resource = useResource(scans);

  const options = useMemo<Option<string>[]>(() => {
    const known = views.map((item) => ({ value: item.id, label: item.name }));
    // A service no longer assigned can still be filtered on when a link names it.
    if (service !== 'all' && !known.some((item) => item.value === service)) {
      const name = scans.scans.find((scan) => scan.serviceId === service)?.serviceName;
      if (name) known.push({ value: service, label: name });
    }
    return [{ value: 'all', label: 'All services' }, ...known];
  }, [views, service, scans.scans]);

  if (resource.status === 'loading') return <LogSkeleton title="History" />;
  if (resource.status === 'error') return <LogError title="History" resource={resource} />;

  const setService = (value: string) => router.setParams({ service: value });
  const chosen = options.find((item) => item.value === service && item.value !== 'all');

  return (
    <ScanLog
      view="student"
      scans={scans.scans}
      now={now}
      refreshing={resource.refreshing && !scans.isFetchingNextPage}
      onRefresh={resource.reload}
      onEndReached={scans.hasNextPage ? () => void scans.fetchNextPage() : undefined}
      loadingMore={scans.isFetchingNextPage}
      header={
        <View style={styles.header}>
          <PageTitle title="History" />
          <View style={styles.filters}>
            {resource.status === 'offline' ? <Banner text={`You’re offline. Showing what was loaded at ${formatTime(resource.savedAt ?? now)}.`} /> : null}
            <Segmented label="Period" options={periods} value={period} onChange={setPeriod} />
            {options.length > 2 ? <ChipRow label="Service" options={options} value={service} onChange={setService} /> : null}
          </View>
        </View>
      }
      empty={
        <Message
          icon="history"
          title={`No ${chosen ? `${chosen.label} ` : ''}scans ${periodText[period]}`}
          body="Scans show up here once staff scan your code."
          action={
            service !== 'all' || period !== '30'
              ? {
                  label: 'Show 30 days, all services',
                  onPress: () => {
                    setPeriod('30');
                    setService('all');
                  },
                }
              : undefined
          }
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  header: { gap: 16 },
  filters: { gap: 10, paddingTop: 8 },
});
