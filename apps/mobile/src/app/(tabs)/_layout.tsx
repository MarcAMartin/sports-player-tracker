import { router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { useWatchlist } from '@player-radar/shared/react';
import { GamesIcon, GearIcon, RadarIcon, ScanIcon, WatchIcon } from '@/components/icons';
import { GAMES_TAB_KEY, usePref, useScannerTab } from '@/lib/prefs';
import { c, takeBackToSettings } from '@/lib/theme';
import { useRefresh } from '@/lib/use-refresh';

export default function TabsLayout() {
  const { entries, ready, mode, refresh } = useWatchlist();
  const showGames = usePref(GAMES_TAB_KEY, 'on', ['on', 'off']) === 'on';
  const showScanner = useScannerTab();
  // Signed in, the tracked list lives on the server: pick up players added or removed on the website
  // (or another phone) every 2 minutes and whenever the app comes back to the foreground.
  // Just switched light / dark from Settings (the screens re-mount): go back there.
  useEffect(() => {
    if (takeBackToSettings()) router.navigate('/settings');
  }, []);
  useRefresh(() => {
    if (mode === 'account') void refresh();
  }, 120_000);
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
      <Tabs.Screen name="games" options={{ title: 'Games', href: showGames ? undefined : null, tabBarIcon: ({ color }) => <GamesIcon color={String(color)} /> }} />
      <Tabs.Screen
        name="tracker"
        options={{ title: ready && entries.length === 0 ? 'Add Player' : 'Tracker', tabBarIcon: ({ color }) => <RadarIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="scan"
        options={{ title: 'Scan', href: showScanner ? undefined : null, tabBarActiveTintColor: c.gold, tabBarIcon: ({ color }) => <ScanIcon color={String(color)} /> }}
      />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color }) => <GearIcon color={String(color)} /> }} />
    </Tabs>
  );
}
