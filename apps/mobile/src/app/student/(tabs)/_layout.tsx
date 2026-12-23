import { Tabs } from 'expo-router/js-tabs';
import { TabBar, type TabItem } from '@/components/navigation/TabBar';
import { TAB_SPACE, TabSpaceContext } from '@/components/navigation/tabSpace';
import { useAppTheme } from '@/theme';

const items: TabItem[] = [
  { name: 'index', label: 'Home', icon: 'home' },
  { name: 'services', label: 'Services', icon: 'services' },
  { name: 'qr', label: 'QR Code', icon: 'qr', primary: true },
  { name: 'history', label: 'History', icon: 'history' },
  { name: 'profile', label: 'Profile', icon: 'profile' },
];

export default function StudentTabs() {
  const { colors } = useAppTheme();
  return (
    <TabSpaceContext value={TAB_SPACE}>
      <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }} tabBar={(props) => <TabBar {...props} items={items} />}>
        {items.map((item) => (
          <Tabs.Screen key={item.name} name={item.name} options={{ title: item.label }} />
        ))}
      </Tabs>
    </TabSpaceContext>
  );
}
