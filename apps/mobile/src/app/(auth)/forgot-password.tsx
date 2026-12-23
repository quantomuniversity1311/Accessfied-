import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card, FormScreen, Icon } from '@/components/ui';
import { useAppTheme } from '@/theme';

/** Passwords are reset in person: the app never emails a reset link. */
export default function ForgotPassword() {
  const router = useRouter();
  const { colors } = useAppTheme();
  return (
    <FormScreen title="Forgot password" intro="Your password is reset by the administration office." onBack={() => router.back()}>
      <Card style={styles.card}>
        {[
          'Contact or visit the administration office with your university ID card.',
          'They will give you a temporary password.',
          'Log in with it. The app will ask you to choose a new password straight away.',
        ].map((text, index) => (
          <View key={text} style={styles.step}>
            <View style={[styles.number, { borderColor: colors.outline }]}>
              <AppText variant="supportStrong">{index + 1}</AppText>
            </View>
            <AppText variant="support" style={styles.fill}>
              {text}
            </AppText>
          </View>
        ))}
      </Card>
      <View style={styles.note}>
        <Icon name="lock" size={20} color="ink3" />
        <AppText variant="support" color="ink2" style={styles.fill}>
          No one from the university will ask for your password.
        </AppText>
      </View>
      <Button label="Back to login" variant="secondary" onPress={() => router.back()} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  number: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  note: { flexDirection: 'row', gap: 10 },
  fill: { flex: 1 },
});
