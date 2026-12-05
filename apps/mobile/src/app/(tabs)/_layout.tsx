import { Tabs } from 'expo-router';
import { useWatchlist } from '@player-radar/shared/react';
import { GamesIcon, GearIcon, RadarIcon, WatchIcon } from '@/components/icons';
import { c } from '@/lib/theme';

export default function TabsLayout() {
  const { entries, ready } = useWatchlist();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.textMuted,
        tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.border },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Player Watch', tabBarIcon: ({ color }) => <WatchIcon color={String(color)} /> }} />
      <Tabs.Screen name="games" options={{ title: 'Games', tabBarIcon: ({ color }) => <GamesIcon color={String(color)} /> }} />
      <Tabs.Screen
        name="tracker"
        options={{ title: ready && entries.length === 0 ? 'Add Player' : 'Tracker', tabBarIcon: ({ color }) => <RadarIcon color={String(color)} /> }}
      />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color }) => <GearIcon color={String(color)} /> }} />
    </Tabs>
  );
}
