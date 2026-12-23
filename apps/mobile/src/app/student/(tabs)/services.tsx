import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { ServiceCard } from '@/components/services/ServiceCard';
import { Banner, Bone, Card, Message, Screen, Skeleton } from '@/components/ui';
import { useResource } from '@/api/hooks';
import { useNow } from '@/hooks/useNow';
import { useServiceViews } from '@/hooks/useStudent';
import { formatTime } from '@/utils/time';

export default function Services() {
  const router = useRouter();
  const { query, views } = useServiceViews();
  const now = useNow();
  const resource = useResource(query);

  if (resource.status === 'loading') {
    return (
      <Screen title="My services">
        <Skeleton label="Loading your services">
          <View style={styles.cards}>
            {[0, 1, 2].map((index) => (
              <Card key={index} style={styles.bone}>
                <Bone width="52%" height={20} />
                <Bone height={14} />
                <Bone width="74%" height={16} />
              </Card>
            ))}
          </View>
        </Skeleton>
      </Screen>
    );
  }

  return (
    <Screen title="My services" refreshing={resource.refreshing} onRefresh={resource.reload}>
      {resource.status === 'error' ? (
        <Message
          icon={resource.noConnection ? 'wifiOff' : 'warning'}
          title={resource.noConnection ? 'You’re offline' : 'Your services didn’t load'}
          body={resource.noConnection ? 'Connect to see what’s open.' : (resource.message ?? 'The server didn’t answer.')}
          action={{ label: 'Try again', onPress: resource.reload }}
        />
      ) : views.length === 0 ? (
        <Message icon="services" title="No services yet" body="Services show up here once the administration office adds them to your account." />
      ) : (
        <View style={styles.cards}>
          {resource.status === 'offline' ? <Banner text={`You’re offline. Showing what was loaded at ${formatTime(resource.savedAt ?? now)}.`} /> : null}
          {views.map((view) => (
            <ServiceCard key={view.id} view={view} now={now} onPress={() => router.push({ pathname: '/student/service/[id]', params: { id: view.id } })} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cards: { gap: 12 },
  bone: { gap: 18, borderRadius: 20, paddingVertical: 24 },
});
