import { isRunningInExpoGo } from 'expo';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useLayoutEffect, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, WatchlistProvider, useAuth, useWatchlist } from '@player-radar/shared/react';
import { api, guestWatchlist, session, sessionStorage } from '@/lib/api';
import { useLiveSurfaces } from '@/lib/live';
import { unregisterPush, usePushRegistration } from '@/lib/notifications';
import { usePref } from '@/lib/prefs';
import { askTracking } from '@/lib/tracking';
import { APPEARANCE_KEY, APPEARANCES, applyScheme, c, storedAppearance, type AppearancePref } from '@/lib/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});
// Expo Go can't customize the splash; store and dev builds fade it out.
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 250, fade: true });

/** Keep the tabs under the login screen when a guest opens it from Settings. */
export const unstable_settings = { anchor: '(tabs)' };

// Match the phone's own UI (keyboard, alerts, pickers) to the appearance before the first frame.
Appearance.setColorScheme(nativeScheme(storedAppearance()));

function nativeScheme(pref: AppearancePref) {
  return pref === 'system' ? 'unspecified' : pref;
}

/** Dark (default), light, or following the phone, from Settings. Swaps the palette before children render. */
function useScheme(): 'dark' | 'light' {
  const pref = usePref<AppearancePref>(APPEARANCE_KEY, 'dark', APPEARANCES);
  const phone = useColorScheme();
  useLayoutEffect(() => Appearance.setColorScheme(nativeScheme(pref)), [pref]);
  const scheme = pref === 'system' ? (phone === 'light' ? 'light' : 'dark') : pref;
  applyScheme(scheme);
  return scheme;
}

export default function RootLayout() {
  // Not memoized by React Compiler: the colours below come from `c`, which changes with the appearance.
  'use no memo';
  const scheme = useScheme();
  const base = scheme === 'light' ? DefaultTheme : DarkTheme;
  const theme = { ...base, colors: { ...base.colors, background: c.bg, card: c.bg, border: c.border, primary: c.accent, text: c.text } };
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <ThemeProvider value={theme}>
          <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
          <AuthProvider api={api} session={session} storage={sessionStorage}>
            <Gate scheme={scheme} />
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Signed-out users only see the login screen; guests and accounts get the tabs. */
function Gate({ scheme }: { scheme: 'dark' | 'light' }) {
  'use no memo';
  const { status, user } = useAuth();
  useEffect(() => {
    if (status === 'loading') return;
    void SplashScreen.hideAsync().catch(() => {});
    // The tracking prompt, first thing on a fresh install (before the ad SDK or notifications ask).
    void askTracking();
    // Back at the login screen: this phone shouldn't keep getting the last account's alerts.
    if (status === 'signedOut') void unregisterPush();
  }, [status]);
  if (status === 'loading') return null;
  return (
    // Re-mount per user so one account never sees another's players. A guest's list moves into
    // the account the first time they sign in.
    <Lists key={user?.id ?? status}>
      {/* Re-mounted when the appearance changes so every screen re-reads the colours. */}
      <Stack
        key={scheme}
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: c.bg },
          statusBarStyle: scheme === 'light' ? 'dark' : 'light',
        }}
      >
        <Stack.Protected guard={status !== 'signedOut'}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="game/[sport]/[league]/[id]" options={{ title: 'Game' }} />
          <Stack.Screen name="player/[sport]/[league]/[id]" options={{ title: 'Player' }} />
          <Stack.Screen name="leaders/[sport]/[league]/[stat]" options={{ title: 'Leaders' }} />
          <Stack.Screen name="trending" options={{ title: 'Trending' }} />
          <Stack.Screen name="scanner" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: '#05080F' }, statusBarStyle: 'light' }} />
          <Stack.Screen name="team/[league]/[id]" options={{ title: 'Team' }} />
          <Stack.Screen name="league/[league]" options={{ title: 'League' }} />
        </Stack.Protected>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack>
    </Lists>
  );
}

function Lists({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return (
    <WatchlistProvider api={api} local={status === 'guest' ? guestWatchlist : undefined} carryOver={status === 'signedIn' ? guestWatchlist : undefined}>
      {children}
      {status !== 'signedOut' && <Push />}
    </WatchlistProvider>
  );
}

/** Asks for notification permission on launch, keeps this phone registered for alerts, and feeds the widget / Live Activity. */
function Push() {
  const { status } = useAuth();
  const { entries } = useWatchlist();
  usePushRegistration({ signedIn: status === 'signedIn', guestPlayers: entries });
  useLiveSurfaces();
  return null;
}
