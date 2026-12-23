import { Tabs } from 'expo-router/js-tabs';
import { TabBar, type TabItem } from '@/components/navigation/TabBar';
import { TAB_SPACE, TabSpaceContext } from '@/components/navigation/tabSpace';
import { useAppTheme } from '@/theme';

const items: TabItem[] = [
  { name: 'index', label: 'Home', icon: 'home' },
  { name: 'scan', label: 'Scan', icon: 'scan', primary: true },
  { name: 'history', label: 'History', icon: 'history' },
  { name: 'profile', label: 'Profile', icon: 'profile' },
];

/** The scanner takes the whole screen; its close button is the way back. */
const hiddenOn = ['scan'];

export default function StaffTabs() {
  const { colors } = useAppTheme();
  return (
    <TabSpaceContext value={TAB_SPACE}>
      <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }} tabBar={(props) => <TabBar {...props} items={items} hiddenOn={hiddenOn} />}>
        {items.map((item) => (
          <Tabs.Screen key={item.name} name={item.name} options={{ title: item.label }} />
        ))}
      </Tabs>
    </TabSpaceContext>
  );
}
