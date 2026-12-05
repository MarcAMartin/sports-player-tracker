import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AuthProvider, WatchlistProvider, useAuth } from '@player-radar/shared/react';
import { api, secureStorage, session } from '@/lib/api';
import { navTheme, palette } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <ThemeProvider value={navTheme}>
      <AuthProvider api={api} session={session} storage={secureStorage}>
        <StatusBar style="light" />
        <RootStack />
      </AuthProvider>
    </ThemeProvider>
  );
}

function RootStack() {
  const { status, user } = useAuth();
  const signedIn = status === 'signedIn';

  // Keep the splash screen up until we know whether there's a saved session.
  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync();
  }, [status]);
  if (status === 'loading') return null;

  return (
    // Re-mount per user so one account never sees another's tracked players.
    <WatchlistProvider key={user?.id ?? 'signed-out'} api={api}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: palette.bg },
          headerTintColor: palette.accent,
          headerTitleStyle: { color: palette.text },
          contentStyle: { backgroundColor: palette.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="player/[sport]/[league]/[id]" options={{ title: '' }} />
          <Stack.Screen name="team/[league]/[id]" options={{ title: 'Roster' }} />
          <Stack.Screen name="browse" options={{ title: 'Browse teams' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </WatchlistProvider>
  );
}
