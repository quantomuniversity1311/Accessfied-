import { useRouter } from 'expo-router';
import { AccountActions, AppearanceSection, ProfileHeader } from '@/components/account/AccountSections';
import { InfoRow, List, Screen } from '@/components/ui';
import { useAccount } from '@/hooks/useStudent';

export default function StudentProfile() {
  const router = useRouter();
  const student = useAccount();
  return (
    <Screen title="Profile" gap={22}>
      <ProfileHeader name={student.name} id={student.id} />
      <List>
        <InfoRow icon="mail" label="Email" value={student.email ?? 'Not on record'} />
        <InfoRow icon="phone" label="Mobile" value={student.mobile ?? 'Not on record'} />
      </List>
      <AppearanceSection />
      <AccountActions onChangePassword={() => router.push('/student/change-password')} />
    </Screen>
  );
}
