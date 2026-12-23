import { StyleSheet, View } from 'react-native';

const CELLS = 10;

/** Time left before the code changes, as ten modules that empty from the right. */
export function Countdown({ secondsLeft, total, size = 9, gap = 4, on, off }: { secondsLeft: number; total: number; size?: number; gap?: number; on: string; off: string }) {
  const lit = total > 0 ? Math.ceil((Math.min(secondsLeft, total) / total) * CELLS) : 0;
  return (
    <View aria-hidden style={[styles.row, { gap }]}>
      {Array.from({ length: CELLS }, (_, index) => (
        <View key={index} style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: index < lit ? on : off }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row' } });
