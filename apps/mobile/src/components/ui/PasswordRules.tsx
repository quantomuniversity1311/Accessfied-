import { StyleSheet, View } from 'react-native';
import type { PasswordCheck } from '@/utils/password';
import { useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { StatusMark } from './Status';

const rules: [keyof PasswordCheck, string][] = [
  ['longEnough', '8 to 128 characters'],
  ['hasNumber', 'Includes a number'],
  ['notId', 'Not your ID'],
  ['matches', 'Both passwords match'],
];

/** Ticks off as the person types, so nothing is refused after they press save. */
export function PasswordRules({ check }: { check: PasswordCheck }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.list}>
      {rules.map(([key, label]) => (
        <View key={key} accessible accessibilityLabel={`${label}: ${check[key] ? 'done' : 'not yet'}`} style={styles.rule}>
          {check[key] ? <StatusMark kind="granted" size={20} /> : <View style={[styles.empty, { borderColor: colors.outline }]} />}
          <AppText variant="supportStrong" color={check[key] ? 'ink' : 'ink2'}>
            {label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  empty: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5 },
});
