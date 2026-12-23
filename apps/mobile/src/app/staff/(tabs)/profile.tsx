import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AccountActions, AppearanceSection, ProfileHeader } from '@/components/account/AccountSections';
import { AppText, IconTile, InfoRow, List, Screen, Section, ToggleRow } from '@/components/ui';
import { useCounter } from '@/hooks/useCounter';
import { useAccount } from '@/hooks/useStudent';
import { usePreferences } from '@/store/preferences';

export default function StaffProfile() {
  const router = useRouter();
  const person = useAccount();
  const { assigned } = useCounter();
  const { autoReturn, vibrate, set } = usePreferences();
  return (
    <Screen title="Profile" gap={22}>
      <ProfileHeader name={person.name} id={person.id} />
      <Section title="Assigned services">
        {assigned.length ? null : (
          <AppText variant="support" color="ink2">
            None right now.
          </AppText>
        )}
        <List>
          {assigned.map((service) => (
            <View key={service.id} accessible style={styles.row}>
              <IconTile name={service.icon} size={42} />
              <View style={styles.fill}>
                <AppText variant="row">{service.name}</AppText>
                <AppText variant="support" color="ink2">
                  {!service.active ? 'Paused' : service.sessions.length === 1 ? '1 session today' : `${service.sessions.length} sessions today`}
                </AppText>
              </View>
            </View>
          ))}
        </List>
      </Section>
      <Section title="Scanning">
        <List>
          <ToggleRow label="Return to scanner automatically" note="After access is granted" value={autoReturn} onChange={(value) => set('autoReturn', value)} />
          <ToggleRow label="Vibrate on each result" value={vibrate} onChange={(value) => set('vibrate', value)} />
        </List>
      </Section>
      <AppearanceSection />
      <Section title="Account">
        <List>
          <InfoRow icon="mail" label="Email" value={person.email ?? 'Not on record'} />
          <InfoRow icon="phone" label="Mobile" value={person.mobile ?? 'Not on record'} />
        </List>
      </Section>
      <AccountActions onChangePassword={() => router.push('/staff/change-password')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  fill: { flex: 1 },
});
