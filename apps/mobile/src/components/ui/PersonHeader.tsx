import { StyleSheet, View } from 'react-native';
import { minuteOfDay } from '@/utils/time';
import { AppText } from './AppText';
import { Avatar } from './Avatar';

/** Campus time, like every other time in the app. */
function greeting(now: number): string {
  const hour = minuteOfDay(now) / 60;
  return hour < 4 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

/** Who is logged in, at the top of both home screens. */
export function PersonHeader({ name, id, now }: { name: string; id: string; now: number }) {
  return (
    <View style={styles.header}>
      <View style={styles.fill}>
        <AppText variant="support" color="ink2">
          {greeting(now)}
        </AppText>
        <AppText variant="person" accessibilityRole="header" numberOfLines={1}>
          {name}
        </AppText>
        <AppText variant="id" color="ink2">
          {id}
        </AppText>
      </View>
      <Avatar name={name} size={54} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fill: { flex: 1, minWidth: 0 },
});
