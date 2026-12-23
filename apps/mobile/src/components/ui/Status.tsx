import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import type { SessionStatus } from '@/types';
import { useAppTheme, type Colors } from '@/theme';
import { AppText } from './AppText';

export type StatusKind = SessionStatus | 'active' | 'granted' | 'denied' | 'retry';

export const statusWords: Record<StatusKind, string> = {
  available: 'Available',
  active: 'Active',
  used: 'Already used',
  upcoming: 'Upcoming',
  closed: 'Closed',
  inactive: 'Inactive',
  granted: 'Granted',
  denied: 'Denied',
  retry: 'Scan again',
};

const glyphs: Partial<Record<StatusKind, string>> = {
  used: 'M3.4 6.8l2.2 2.1 4-4.4',
  granted: 'M3.4 6.8l2.2 2.1 4-4.4',
  denied: 'M4 4l5 5M9 4l-5 5',
  closed: 'M3.7 6.5h5.6',
};

function fillFor(kind: StatusKind, colors: Colors): string | null {
  switch (kind) {
    case 'available':
    case 'active':
    case 'granted':
      return colors.okMark;
    case 'used':
      return colors.primary;
    case 'denied':
      return colors.noMark;
    case 'closed':
      return colors.ink3;
    case 'retry':
      return colors.warn;
    default:
      return null;
  }
}

/** A QR module whose shape, not only its colour, changes with the state. */
export function StatusMark({ kind, size = 13, colors: override }: { kind: StatusKind; size?: number; colors?: Colors }) {
  const theme = useAppTheme();
  const colors = override ?? theme.colors;
  const fill = fillFor(kind, colors);
  const outline = kind === 'upcoming' ? colors.ink2 : colors.ink3;
  const glyph = glyphs[kind];
  return (
    <Svg width={size} height={size} viewBox="0 0 13 13" aria-hidden>
      {fill ? <Rect width={13} height={13} rx={3.9} fill={fill} /> : <Rect x={1} y={1} width={11} height={11} rx={3.2} fill="none" stroke={outline} strokeWidth={2} />}
      {kind === 'inactive' ? <Path d="M3.2 9.8l6.6-6.6" stroke={outline} strokeWidth={2} fill="none" /> : null}
      {glyph ? <Path d={glyph} stroke={kind === 'used' ? colors.onPrimary : colors.onMark} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
    </Svg>
  );
}

const inkFor = (kind: StatusKind): keyof Colors => {
  if (kind === 'available' || kind === 'active' || kind === 'granted') return 'ok';
  if (kind === 'denied') return 'no';
  if (kind === 'retry') return 'warn';
  return kind === 'used' ? 'ink' : 'ink2';
};

export function StatusLabel({ kind, label = statusWords[kind], large = false }: { kind: StatusKind; label?: string; large?: boolean }) {
  return (
    <View style={styles.label}>
      <StatusMark kind={kind} />
      <AppText variant={large ? 'supportStrong' : 'captionStrong'} color={inkFor(kind)} numberOfLines={1} style={styles.shrink}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 },
  shrink: { flexShrink: 1 },
});
