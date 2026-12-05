import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, WatchlistProvider, useAuth } from '@player-radar/shared/react';
import { api, guestWatchlist, session, sessionStorage } from '@/lib/api';
import { c } from '@/lib/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 250, fade: true });

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: c.bg, card: c.bg, border: c.border, primary: c.accent, text: c.text },
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
          <AuthProvider api={api} session={session} storage={sessionStorage}>
            <Gate />
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Signed-out users only see the login screen; guests and accounts get the tabs. */
function Gate() {
  const { status, user } = useAuth();
  useEffect(() => {
    if (status !== 'loading') void SplashScreen.hideAsync().catch(() => {});
  }, [status]);
  if (status === 'loading') return null;
  return (
    // Re-mount per user so one account never sees another's players. A guest's list moves into
    // the account the first time they sign in.
    <Lists key={user?.id ?? status}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Protected guard={status !== 'signedOut'}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="game/[sport]/[league]/[id]" options={{ title: 'Game' }} />
          <Stack.Screen name="player/[sport]/[league]/[id]" options={{ title: 'Player' }} />
        </Stack.Protected>
        <Stack.Screen name="login" options={{ headerShown: false, presentation: status === 'guest' ? 'modal' : 'card' }} />
      </Stack>
    </Lists>
  );
}

function Lists({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return (
    <WatchlistProvider api={api} local={status === 'guest' ? guestWatchlist : undefined} carryOver={status === 'signedIn' ? guestWatchlist : undefined}>
      {children}
    </WatchlistProvider>
  );
}
