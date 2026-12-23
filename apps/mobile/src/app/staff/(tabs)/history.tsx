import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useMyScans, useResource, type ScanFilter } from '@/api/hooks';
import { LogError, LogSkeleton } from '@/components/scans/LogStates';
import { ScanLog } from '@/components/scans/ScanLog';
import { Banner, Chip, Message, PageTitle, Segmented, TextField, type Option } from '@/components/ui';
import { useCounter } from '@/hooks/useCounter';
import { useDebounced } from '@/hooks/useDebounced';
import { useNow } from '@/hooks/useNow';
import { space, useAppTheme } from '@/theme';
import { campusDate, DAY, formatTime } from '@/utils/time';

type Outcome = 'all' | 'GRANTED' | 'DENIED';
const outcomes: Option<Outcome>[] = [
  { value: 'all', label: 'All' },
  { value: 'GRANTED', label: 'Granted' },
  { value: 'DENIED', label: 'Denied' },
];

export default function StaffHistory() {
  const { colors } = useAppTheme();
  const { assigned } = useCounter();
  const now = useNow();
  const [query, setQuery] = useState('');
  const [outcome, setOutcome] = useState<Outcome>('all');
  const [days, setDays] = useState(1);
  const [service, setService] = useState('all');
  // The search is sent to the server once typing settles.
  const search = useDebounced(query.trim());
  const filter: ScanFilter = {
    from: campusDate(now - (days - 1) * DAY),
    serviceId: service === 'all' ? undefined : service,
    decision: outcome === 'all' ? undefined : outcome,
    q: search.length >= 2 ? search.slice(0, 100) : undefined,
  };
  const scans = useMyScans(filter);
  const resource = useResource(scans);

  if (resource.status === 'loading' && !query) return <LogSkeleton title="Scan history" />;
  if (resource.status === 'error') return <LogError title="Scan history" resource={resource} />;

  const clear = () => {
    setQuery('');
    setOutcome('all');
    setDays(7);
    setService('all');
  };

  return (
    <ScanLog
      view="staff"
      scans={scans.scans}
      now={now}
      refreshing={resource.refreshing && !scans.isFetchingNextPage}
      onRefresh={resource.reload}
      onEndReached={scans.hasNextPage ? () => void scans.fetchNextPage() : undefined}
      loadingMore={scans.isFetchingNextPage}
      header={
        <View style={styles.header}>
          <PageTitle title="Scan history" />
          <View style={styles.filters}>
            {resource.status === 'offline' ? <Banner text={`You’re offline. Showing what was loaded at ${formatTime(resource.savedAt ?? now)}.`} /> : null}
            <TextField label="Search scans" hideLabel icon="search" placeholder="Name or student ID" value={query} onChangeText={setQuery} returnKeyType="search" clearButtonMode="while-editing" maxLength={100} />
            <Segmented label="Result" options={outcomes} value={outcome} onChange={setOutcome} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
              <View accessibilityRole="radiogroup" accessibilityLabel="Period" style={styles.group}>
                <Chip label="Today" selected={days === 1} onPress={() => setDays(1)} />
                <Chip label="7 days" selected={days === 7} onPress={() => setDays(7)} />
                <Chip label="30 days" selected={days === 30} onPress={() => setDays(30)} />
              </View>
              {assigned.length > 1 ? (
                <>
                  <View style={[styles.divider, { backgroundColor: colors.lineStrong }]} />
                  <View accessibilityRole="radiogroup" accessibilityLabel="Service" style={styles.group}>
                    <Chip label="All services" selected={service === 'all'} onPress={() => setService('all')} />
                    {assigned.map((item) => (
                      <Chip key={item.id} label={item.name} selected={service === item.id} onPress={() => setService(item.id)} />
                    ))}
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      }
      empty={
        scans.isPending ? (
          <View />
        ) : (
          <Message
            icon={search ? 'search' : 'history'}
            title={search ? `No scans for “${search}”` : 'No scans match'}
            body={search ? 'Check the spelling, or search by student ID.' : 'Try a longer period or another result.'}
            action={{ label: 'Clear filters', onPress: clear }}
          />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  header: { gap: 16 },
  filters: { gap: 10, paddingTop: 8 },
  bleed: { marginHorizontal: -space.gutter, flexGrow: 0 },
  chips: { gap: 8, paddingHorizontal: space.gutter, alignItems: 'center' },
  group: { flexDirection: 'row', gap: 8 },
  divider: { width: 1, height: 26, marginHorizontal: 2 },
});
