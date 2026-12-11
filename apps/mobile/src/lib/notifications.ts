import * as Notifications from 'expo-notifications';
import { IosAuthorizationStatus } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { DEFAULT_NOTIFICATION_PREFS, NOTIFICATION_TYPES, activeFollowedGames, parseFollowedGames, type NotificationPrefs, type NotificationType, type PlayerSummary } from '@player-radar/shared';
import { api } from './api';
import { FOLLOWED_TEAMS_KEY, parseFollowedTeams } from './followed-teams';
import { FOLLOWED_GAMES_KEY } from './followed-games';
import { usePref } from './prefs';
import { kv } from './storage';
import { askTracking } from './tracking';

const PREFS_KEY = 'statline.notify.prefs';
const TOKEN_KEY = 'statline.notify.token';

// Show alerts as banners even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

// ---- Per-type switches, kept on the phone and sent to the server with the device token.

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const readRaw = () => {
  try {
    return kv.get(PREFS_KEY);
  } catch {
    return null;
  }
};
function parse(raw: string | null): NotificationPrefs {
  const prefs = { ...DEFAULT_NOTIFICATION_PREFS };
  try {
    const saved = raw ? (JSON.parse(raw) as Partial<NotificationPrefs>) : {};
    for (const t of NOTIFICATION_TYPES) if (typeof saved[t.key] === 'boolean') prefs[t.key] = saved[t.key] as boolean;
  } catch {}
  return prefs;
}

export function useNotificationPrefs(): NotificationPrefs {
  const raw = useSyncExternalStore(subscribe, readRaw);
  return parse(raw);
}

export function setNotificationPref(key: NotificationType, on: boolean) {
  const next = { ...parse(readRaw()), [key]: on };
  try {
    kv.set(PREFS_KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((fn) => fn());
}

// ---- Permission

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function getPermission(): Promise<PermissionState> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/** Shows Apple's "Allow notifications?" prompt (only ever appears once per install). */
export async function askPermission(): Promise<PermissionState> {
  const p = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

/** The permission, re-checked whenever the app comes back to the front (e.g. from iOS Settings). */
export function usePermission(): [PermissionState | undefined, (p: PermissionState) => void] {
  const state = useSyncExternalStore(permSubscribe, () => perm);
  useEffect(() => {
    void getPermission().then(setPerm).catch(() => {});
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void getPermission().then(setPerm).catch(() => {});
    });
    return () => sub.remove();
  }, []);
  return [state, setPerm];
}
let perm: PermissionState | undefined;
const permListeners = new Set<() => void>();
const permSubscribe = (fn: () => void) => {
  permListeners.add(fn);
  return () => permListeners.delete(fn);
};
function setPerm(p: PermissionState) {
  if (p === perm) return;
  perm = p;
  permListeners.forEach((fn) => fn());
}

// ---- Registration

/**
 * Runs inside the signed-in / guest app: asks for permission on first launch, then registers this
 * phone's APNs token with the API (again whenever the switches, the account or a guest's players change).
 * Tapping an alert opens its game.
 */
export function usePushRegistration({ signedIn, guestPlayers }: { signedIn: boolean; guestPlayers: PlayerSummary[] }) {
  const prefs = useNotificationPrefs();
  const [permission, setPermission] = usePermission();
  const asked = useRef(false);

  // First launch: ask right away.
  useEffect(() => {
    if (Platform.OS === 'web' || permission !== 'undetermined' || asked.current) return;
    asked.current = true;
    // After the tracking prompt: iOS shows one system prompt at a time and drops the other.
    void askTracking()
      .then(askPermission)
      .then(setPermission)
      .catch(() => {});
  }, [permission, setPermission]);

  const players = signedIn ? '' : JSON.stringify(guestPlayers.map((p) => [p.league, p.id]));
  const prefsKey = JSON.stringify(prefs);
  // Teams followed with the bell on their team page (alert when each game starts).
  const teamsRaw = usePref(FOLLOWED_TEAMS_KEY, '');
  // Single games followed with the bell on their match preview.
  const gamesRaw = usePref(FOLLOWED_GAMES_KEY, '');
  useEffect(() => {
    if (Platform.OS !== 'ios' || permission !== 'granted') return;
    let cancelled = false;
    (async () => {
      const { data: token } = await Notifications.getDevicePushTokenAsync();
      if (cancelled || typeof token !== 'string') return;
      kv.set(TOKEN_KEY, token);
      await api.registerPush({
        token,
        platform: 'ios',
        // Development builds get their tokens from Apple's sandbox; TestFlight and the App Store use production.
        env: __DEV__ ? 'sandbox' : 'production',
        prefs: JSON.parse(prefsKey) as NotificationPrefs,
        players: signedIn ? [] : guestPlayers,
        teams: parseFollowedTeams(teamsRaw),
        games: activeFollowedGames(parseFollowedGames(gamesRaw)),
      });
    })().catch((e) => console.warn('Push registration failed:', (e as Error).message));
    return () => {
      cancelled = true;
    };
    // guestPlayers is captured through `players` so a new array with the same players doesn't re-register.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permission, signedIn, players, prefsKey, teamsRaw, gamesRaw]);

  // Open the game when an alert is tapped (also when it launched the app).
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const path = last.notification.request.content.data?.path;
    if (typeof path === 'string' && path.startsWith('/game/')) router.push(path as never);
  }, [last]);
}

/** This phone's APNs device token once push is registered (null before / without permission). */
export function deviceToken(): string | null {
  try {
    return kv.get(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Stop alerts to this phone (after signing out to the login screen). */
export async function unregisterPush() {
  let token: string | null = null;
  try {
    token = kv.get(TOKEN_KEY);
  } catch {}
  if (!token) return;
  await api.unregisterPush(token).catch(() => {});
}
