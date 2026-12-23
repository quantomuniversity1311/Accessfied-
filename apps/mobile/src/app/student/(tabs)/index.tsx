import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useMyScans, useResource } from '@/api/hooks';
import { iconFor } from '@/api/mappers';
import { ServiceTile } from '@/components/services/ServiceTile';
import { PassCard } from '@/components/student/PassCard';
import { AppText, Banner, Bone, Card, Enter, IconTile, List, Message, PersonHeader, Screen, Section, Skeleton } from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { useAccount, useServiceViews } from '@/hooks/useStudent';
import { radius, useAppTheme } from '@/theme';
import { formatDayAndTime, formatTime } from '@/utils/time';

export default function StudentHome() {
  const router = useRouter();
  const student = useAccount();
  const { query, views } = useServiceViews();
  const recentQuery = useMyScans({ decision: 'GRANTED', limit: 2 });
  const now = useNow();
  const resource = useResource(query);

  if (resource.status === 'loading') return <HomeSkeleton />;

  // The next session of each active service, soonest first.
  const upNext = views
    .filter((view) => view.active && view.next)
    .map((view) => ({ view, session: view.next! }))
    .sort((a, b) => a.session.startsAt - b.session.startsAt)
    .slice(0, 2);
  const recent = recentQuery.scans.slice(0, 2);

  return (
    <Screen refreshing={resource.refreshing} onRefresh={resource.reload}>
      <Enter>
        <PersonHeader name={student.name} id={student.id} now={now} />
      </Enter>

      <Enter order={1}>
        <View style={styles.top}>
          {resource.status === 'offline' ? <Banner text={`You’re offline. Showing what was loaded at ${formatTime(resource.savedAt ?? now)}.`} /> : null}
          <PassCard onOpen={() => router.push('/student/qr-full')} />
        </View>
      </Enter>

      {resource.status === 'error' ? (
        <Message
          icon={resource.noConnection ? 'wifiOff' : 'warning'}
          title={resource.noConnection ? 'You’re offline' : 'Your services didn’t load'}
          body={resource.noConnection ? 'Connect to see what’s open.' : (resource.message ?? 'The server didn’t answer.')}
          action={{ label: 'Try again', onPress: resource.reload }}
        />
      ) : (
        <>
          <Enter order={2}>
            <Section title="Your services" action={views.length ? { label: 'See all', onPress: () => router.navigate('/student/services') } : undefined}>
              {views.length ? (
                <View style={styles.tiles}>
                  {views.map((view) => (
                    <ServiceTile key={view.id} view={view} onPress={() => router.push({ pathname: '/student/service/[id]', params: { id: view.id } })} />
                  ))}
                </View>
              ) : (
                <Note text="No services yet. They show up here once the administration office adds them to your account." />
              )}
            </Section>
          </Enter>

          <Enter order={3}>
            <Section title="Up next">
              {upNext.length ? (
                <List>
                  {upNext.map(({ view, session }) => (
                    <View key={`${view.id}-${session.id}`} accessible style={styles.row}>
                      <IconTile name={view.icon} size={38} />
                      <View style={styles.fill}>
                        <AppText variant="rowSmall">{session.name}</AppText>
                        <AppText variant="caption" color="ink2">
                          {view.name}
                        </AppText>
                      </View>
                      <AppText variant="rowSmall" tabular>
                        {formatDayAndTime(session.startsAt, now).replace('Today, ', '')}
                      </AppText>
                    </View>
                  ))}
                </List>
              ) : (
                <Note text="Nothing else is scheduled." />
              )}
            </Section>
          </Enter>

          <Enter order={4}>
            <Section title="Recently used" action={{ label: 'See all', onPress: () => router.navigate('/student/history') }}>
              {recent.length ? (
                <List>
                  {recent.map((scan) => (
                    <View key={scan.id} accessible style={styles.row}>
                      <IconTile name={iconFor(scan.serviceName)} size={38} />
                      <AppText variant="rowSmall" style={styles.fill}>
                        {scan.sessionName ?? scan.serviceName}
                      </AppText>
                      <AppText variant="caption" color="ink2">
                        {formatDayAndTime(scan.at, now)}
                      </AppText>
                    </View>
                  ))}
                </List>
              ) : (
                <Note text="Your scans will show up here." />
              )}
            </Section>
          </Enter>
        </>
      )}
    </Screen>
  );
}

function Note({ text }: { text: string }) {
  return (
    <Card>
      <AppText variant="support" color="ink2">
        {text}
      </AppText>
    </Card>
  );
}

function HomeSkeleton() {
  const { colors } = useAppTheme();
  return (
    <Screen>
      <Skeleton label="Loading your services">
        <View style={styles.header}>
          <View style={styles.bones}>
            <Bone width={96} height={13} />
            <Bone width={176} height={24} />
            <Bone width={88} height={13} />
          </View>
          <Bone width={54} height={54} round={16} />
        </View>
        <View style={[styles.passBone, { backgroundColor: colors.pass }]}>
          <Bone width={180} height={180} round={18} color={colors.passLine} />
          <View style={[styles.fill, styles.bones]}>
            <Bone height={17} color={colors.passLine} />
            <Bone width="60%" height={12} color={colors.passLine} />
          </View>
        </View>
        <Bone width={128} height={18} />
        <View style={[styles.tiles, styles.tileBones]}>
          {[0, 1, 2, 3].map((index) => (
            <Card key={index} style={styles.tileBone}>
              <Bone width="62%" height={18} />
              <Bone width="88%" height={13} />
              <Bone width="46%" height={13} />
            </Card>
          ))}
        </View>
      </Skeleton>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  top: { gap: 14 },
  fill: { flex: 1, minWidth: 0 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  bones: { gap: 9 },
  passBone: { flexDirection: 'row', gap: 16, padding: 16, borderRadius: radius.pass, marginTop: 26, marginBottom: 30 },
  tileBones: { marginTop: 14 },
  tileBone: { flexGrow: 1, flexBasis: '45%', gap: 12 },
});
