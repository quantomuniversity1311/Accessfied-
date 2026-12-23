import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useMyScans, useResource } from '@/api/hooks';
import { ScanRow } from '@/components/scans/ScanRow';
import { SessionPanel } from '@/components/staff/SessionPanel';
import { AppText, Banner, Bone, Card, Enter, List, Message, PersonHeader, Screen, Section, Segmented, Skeleton, StatusMark } from '@/components/ui';
import { useCounter } from '@/hooks/useCounter';
import { useNow } from '@/hooks/useNow';
import { useAccount } from '@/hooks/useStudent';
import { radius, useAppTheme } from '@/theme';
import { campusDate, formatTime } from '@/utils/time';

export default function StaffHome() {
  const router = useRouter();
  const person = useAccount();
  const now = useNow();
  const { query, assigned, service, selectService } = useCounter();
  const resource = useResource(query);
  const recent = useMyScans({ from: campusDate(now), serviceId: service?.id, limit: 3 }, service !== undefined);

  return (
    <Screen
      gap={14}
      refreshing={resource.refreshing}
      onRefresh={() => {
        resource.reload();
        void recent.refetch();
      }}>
      <View style={styles.header}>
        <PersonHeader name={person.name} id={person.id} now={now} />
      </View>

      {resource.status === 'loading' ? (
        <Skeleton label="Loading your counter">
          <Bone height={220} round={24} />
          <View style={styles.stats}>
            <Bone width="48.5%" height={90} round={18} />
            <Bone width="48.5%" height={90} round={18} />
          </View>
        </Skeleton>
      ) : resource.status === 'error' ? (
        <Message
          icon={resource.noConnection ? 'wifiOff' : 'warning'}
          title={resource.noConnection ? 'You’re offline' : 'Your counter didn’t load'}
          body={resource.noConnection ? 'Connect before you start scanning. Scans can’t be checked offline.' : (resource.message ?? 'The server didn’t answer.')}
          action={{ label: 'Try again', onPress: resource.reload }}
        />
      ) : !service ? (
        <Message icon="ban" title="No services to scan for" body="You aren’t assigned to any service right now. Contact the administration office." action={{ label: 'Check again', onPress: resource.reload }} />
      ) : (
        <>
          {assigned.length > 1 ? <Segmented label="Service at this counter" options={assigned.map((item) => ({ value: item.id, label: item.name }))} value={service.id} onChange={selectService} /> : <AppText variant="rowSmall">{service.name}</AppText>}

          {resource.status === 'offline' ? <Banner text={`You’re offline. Scans can’t be checked. Showing what was loaded at ${formatTime(resource.savedAt ?? now)}.`} /> : null}

          <Enter>
            <SessionPanel service={service} now={now} onScan={() => router.navigate('/staff/scan')} />
          </Enter>

          <Enter order={1}>
            <View style={styles.stats}>
              <Stat value={service.grantedToday ?? 0} label="Granted today" kind="granted" />
              <Stat value={service.deniedToday ?? 0} label="Denied today" kind="denied" />
            </View>
          </Enter>
          <Enter order={2}>
            <View style={styles.recent}>
              <Section title="Recent scans" action={recent.scans.length ? { label: 'See all', onPress: () => router.navigate('/staff/history') } : undefined}>
                {recent.scans.length ? (
                  <List>
                    {recent.scans.slice(0, 3).map((scan) => (
                      <ScanRow key={scan.id} scan={scan} view="brief" />
                    ))}
                  </List>
                ) : (
                  <Card>
                    <AppText variant="support" color="ink2">
                      {recent.isPending ? 'Loading…' : 'No scans yet today.'}
                    </AppText>
                  </Card>
                )}
              </Section>
            </View>
          </Enter>
        </>
      )}
    </Screen>
  );
}

function Stat({ value, label, kind }: { value: number; label: string; kind: 'granted' | 'denied' }) {
  const { colors } = useAppTheme();
  const granted = kind === 'granted';
  return (
    <View style={[styles.stat, { backgroundColor: granted ? colors.okTint : colors.noTint }]}>
      <View accessible accessibilityLabel={`${value} ${label.toLowerCase()}`}>
        <AppText variant="figure" color={granted ? 'ok' : 'no'} tabular>
          {value}
        </AppText>
        <View style={styles.statLabel}>
          <StatusMark kind={kind} />
          <AppText variant="supportStrong" color="ink2">
            {label}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 4 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderRadius: radius.card, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 15 },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  recent: { marginTop: 12 },
});
