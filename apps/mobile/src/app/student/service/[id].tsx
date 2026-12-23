import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useMyScans, useResource } from '@/api/hooks';
import { DayStrip } from '@/components/services/DayStrip';
import { SessionRow } from '@/components/services/SessionRow';
import { AppText, Banner, Card, IconTile, List, Message, Screen, Section, StatusLabel, StatusMark } from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { inactiveReason, useServiceViews } from '@/hooks/useStudent';
import type { ServiceView } from '@/types';
import { formatDayAndTime, formatMinutes, formatTime, minuteOfDay } from '@/utils/time';

const at = (time: number) => formatMinutes(minuteOfDay(time));

function availability(view: ServiceView, now: number): string {
  const { status, current, next } = view;
  if (!view.active) return inactiveReason(view);
  if (current && status === 'used') return `${current.name} already used`;
  if (current) return `${current.name} is open till ${at(current.endsAt)}`;
  if (next) return `${next.name} opens ${formatDayAndTime(next.startsAt, now).replace('Today, ', 'at ')}`;
  return 'Closed for today';
}

const policyText = (view: ServiceView) =>
  view.mode === 'UNLIMITED' ? 'No limit on use while a session is open.' : view.mode === 'DAILY' ? 'The limit counts across the whole day.' : view.mode === 'SESSION' ? 'The limit counts per session.' : undefined;

export default function ServiceDetails() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { query, views } = useServiceViews();
  const resource = useResource(query);
  const view = views.find((item) => item.id === id);
  const recent = useMyScans({ serviceId: id, limit: 4 }, view !== undefined);
  const now = useNow();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/student/services'));

  if (resource.status === 'loading') return <Screen onBack={goBack}>{null}</Screen>;

  if (!view) {
    return (
      <Screen onBack={goBack}>
        <Message
          icon={resource.status === 'error' ? 'warning' : 'search'}
          title={resource.status === 'error' ? 'This service didn’t load' : 'Service not found'}
          body={resource.status === 'error' ? (resource.message ?? 'Try again.') : 'It isn’t assigned to your account.'}
          action={resource.status === 'error' ? { label: 'Try again', onPress: resource.reload } : { label: 'My services', onPress: () => router.replace('/student/services') }}
        />
      </Screen>
    );
  }

  const policy = policyText(view);

  return (
    <Screen onBack={goBack} refreshing={resource.refreshing} onRefresh={resource.reload}>
      {resource.status === 'offline' ? <Banner text={`You’re offline. Showing what was loaded at ${formatTime(resource.savedAt ?? now)}.`} /> : null}
      <View style={styles.head}>
        <IconTile name={view.icon} size={58} muted={!view.active} />
        <View style={styles.fill}>
          <AppText variant="title" accessibilityRole="header">
            {view.name}
          </AppText>
          <StatusLabel kind={view.status} label={availability(view, now)} large />
        </View>
      </View>

      {view.sessions.length ? (
        <Card style={styles.strip}>
          <DayStrip sessions={view.sessions} now={view.active ? now : undefined} height={22} hours />
        </Card>
      ) : null}

      <Section title="Today’s sessions">
        {view.sessions.length ? (
          <List>
            {view.sessions.map((session) => (
              <SessionRow key={session.id} session={session} showUsage={view.active} />
            ))}
          </List>
        ) : (
          <Card>
            <AppText variant="support" color="ink2">
              No sessions today.{view.next ? ` Next: ${view.next.name}, ${formatDayAndTime(view.next.startsAt, now)}.` : ''}
            </AppText>
          </Card>
        )}
        {policy ? (
          <AppText variant="caption" color="ink2" style={styles.policy}>
            {policy}
          </AppText>
        ) : null}
      </Section>

      <Section title="Recent use" action={recent.scans.length ? { label: 'See all', onPress: () => router.navigate({ pathname: '/student/history', params: { service: view.id } }) } : undefined}>
        {recent.scans.length ? (
          <List>
            {recent.scans.map((scan) => (
              <View key={scan.id} accessible accessibilityLabel={`${scan.sessionName ?? view.name}, ${formatDayAndTime(scan.at, now)}, ${scan.granted ? 'granted' : `denied, ${scan.reasonText}`}`} style={styles.row}>
                <AppText variant="rowSmall" style={styles.fill}>
                  {scan.sessionName ?? view.name}
                </AppText>
                <AppText variant="caption" color="ink2">
                  {formatDayAndTime(scan.at, now)}
                </AppText>
                <StatusMark kind={scan.granted ? 'granted' : 'denied'} size={15} />
              </View>
            ))}
          </List>
        ) : (
          <Card>
            <AppText variant="support" color="ink2">
              {recent.isPending ? 'Loading…' : `You haven’t used ${view.name} yet.`}
            </AppText>
          </Card>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  fill: { flex: 1, minWidth: 0, gap: 2 },
  strip: { paddingBottom: 12 },
  policy: { marginTop: 8 },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
});
