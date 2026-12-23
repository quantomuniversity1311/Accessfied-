import { useRouter } from 'expo-router';
import { Message, Screen } from '@/components/ui';

export default function NotFound() {
  const router = useRouter();
  return (
    <Screen>
      <Message icon="search" title="This page doesn’t exist" body="The link may be old, or mistyped." action={{ label: 'Go to the start', onPress: () => router.replace('/') }} />
    </Screen>
  );
}
