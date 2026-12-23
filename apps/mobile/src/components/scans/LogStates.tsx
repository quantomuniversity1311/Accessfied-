import { StyleSheet, View } from 'react-native';
import { Bone, Card, Message, Screen, Skeleton } from '@/components/ui';
import type { Resource } from '@/api/hooks';

export function LogSkeleton({ title }: { title: string }) {
  return (
    <Screen title={title}>
      <Skeleton label="Loading your history">
        <View style={styles.stack}>
          <Bone height={52} round={15} />
          <Bone height={44} width="80%" round={12} />
          <Card style={styles.card}>
            {[0, 1, 2, 3, 4].map((index) => (
              <View key={index} style={styles.row}>
                <Bone width={44} height={44} round={13} />
                <View style={styles.lines}>
                  <Bone width="58%" height={16} />
                  <Bone width="36%" height={13} />
                </View>
                <Bone width={64} height={14} />
              </View>
            ))}
          </Card>
        </View>
      </Skeleton>
    </Screen>
  );
}

export function LogError({ title, resource }: { title: string; resource: Resource }) {
  return (
    <Screen title={title}>
      <Message
        icon={resource.noConnection ? 'wifiOff' : 'warning'}
        title={resource.noConnection ? 'You’re offline' : 'Your history didn’t load'}
        body={resource.noConnection ? 'Connect to see your scans.' : (resource.message ?? 'The server didn’t answer.')}
        action={{ label: 'Try again', onPress: resource.reload }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12, marginTop: 8 },
  card: { gap: 24, marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lines: { flex: 1, gap: 8 },
});
