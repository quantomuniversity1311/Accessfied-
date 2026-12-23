import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Avatar, Button, Card, LinkRow, List, Section, Segmented, type Option } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { usePreferences, type ThemeChoice } from '@/store/preferences';

export function ProfileHeader({ name, id }: { name: string; id: string }) {
  return (
    <View style={styles.header}>
      <Avatar name={name} size={84} />
      <View style={styles.fill}>
        <AppText variant="message">{name}</AppText>
        <AppText variant="idLarge" color="ink2">
          {id}
        </AppText>
      </View>
    </View>
  );
}

const themes: Option<ThemeChoice>[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function AppearanceSection() {
  const theme = usePreferences((state) => state.theme);
  const setPreference = usePreferences((state) => state.set);
  return (
    <Section title="Appearance">
      <Segmented label="Appearance" options={themes} value={theme} onChange={(value) => setPreference('theme', value)} />
    </Section>
  );
}

/** Password and logout: the same for students and staff. */
export function AccountActions({ onChangePassword }: { onChangePassword: () => void }) {
  const signOut = useAuthStore((state) => state.signOut);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (confirming) {
    return (
      <Card style={styles.confirm}>
        <AppText variant="row">Log out of this device?</AppText>
        <View style={styles.buttons}>
          <Button label="Stay" variant="secondary" onPress={() => setConfirming(false)} style={styles.fill} />
          <Button
            label="Log out"
            loading={busy}
            onPress={() => {
              setBusy(true);
              void signOut();
            }}
            style={styles.fill}
          />
        </View>
      </Card>
    );
  }
  return (
    <List>
      <LinkRow icon="key" label="Change password" onPress={onChangePassword} />
      <LinkRow icon="logout" label="Log out" danger onPress={() => setConfirming(true)} />
    </List>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 6 },
  fill: { flex: 1 },
  confirm: { gap: 14 },
  buttons: { flexDirection: 'row', gap: 10 },
});
