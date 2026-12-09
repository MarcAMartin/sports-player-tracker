import { addPushToStartTokenListener, after } from 'expo-widgets';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { sortLiveRows, toLiveRow, type LivePlayersState, type TodayGame } from '@player-radar/shared';
import { useWatchlist } from '@player-radar/shared/react';
import PlayersLive from '@/widgets/players-live';
import PlayersWidget from '@/widgets/players-widget';
import { api } from './api';
import { deviceToken, useNotificationPrefs } from './notifications';

const MAX_ROWS = 6;
const REFRESH_MS = 60_000;

/** Today's games (live first) as widget / Live Activity rows. */
function toState(games: TodayGame[]): LivePlayersState {
  return { rows: sortLiveRows(games.map(toLiveRow)).slice(0, MAX_ROWS), updated: Date.now() };
}

/** Tell the server about this phone's Live Activity tokens so it can start / update them by push. */
async function report(extra: { startToken?: string } = {}) {
  const token = deviceToken();
  if (!token) return;
  const activities: { id: string; token: string }[] = [];
  for (const a of PlayersLive.getInstances()) {
    const t = await a.getPushToken().catch(() => null);
    if (t) activities.push({ id: a.getId(), token: t });
  }
  await api.registerLiveActivity({ token, activities, ...extra }).catch(() => {});
}

/**
 * Keeps the home screen widget and the "Your players live" Live Activity current while the app
 * runs, and hands the server the tokens it needs to keep the activity going when the app is closed.
 */
export function useLiveSurfaces() {
  const { loadToday, revision, entries } = useWatchlist();
  const prefs = useNotificationPrefs();
  const enabled = prefs.liveActivity !== false;
  const watched = useRef(new Set<string>());

  // Push-to-start token (iOS 17.2+): lets the server start the activity when a game goes live.
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const sub = addPushToStartTokenListener((e) => void report({ startToken: e.activityPushToStartToken }));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let stopped = false;

    const tick = async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(start.getTime() + 24 * 3600_000);
      const games = entries.length ? await loadToday({ from: start.toISOString(), to: end.toISOString() }).catch(() => null) : [];
      if (stopped || !games) return;
      const state = toState(games);
      // Nobody plays today: the widget shows the last day's finals and the next three days' games instead of sitting empty.
      let widget = state;
      if (!games.length && entries.length) {
        const around = await loadToday({ from: new Date(Date.now() - 24 * 3600_000).toISOString(), to: new Date(Date.now() + 3 * 24 * 3600_000 - 60_000).toISOString() }).catch(() => null);
        if (stopped) return;
        if (around?.length) widget = toState(around);
      }
      PlayersWidget.updateSnapshot(widget);

      // The Live Activity: live games (plus finals while something is still on).
      const liveState = { ...state, rows: state.rows.filter((r) => r.state !== 'pre') };
      const anyLive = liveState.rows.some((r) => r.state === 'in');
      const running = PlayersLive.getInstances();
      try {
        if (!enabled || !anyLive) {
          for (const a of running) await a.end(enabled ? after(new Date(Date.now() + 15 * 60_000)) : 'immediate', liveState);
        } else if (running.length) {
          for (const a of running) await a.update(liveState, new Date(Date.now() + 10 * 60_000));
        } else {
          const top = liveState.rows[0];
          PlayersLive.start(liveState, `statline:/${top.path}`, new Date(Date.now() + 10 * 60_000));
        }
      } catch (e) {
        // Live Activities switched off for StatLine in iOS Settings, or not supported on this device.
        console.warn('Live Activity:', (e as Error).message);
      }

      // Activities the server started while the app was closed: pass their update tokens on.
      const now = PlayersLive.getInstances();
      for (const a of now) {
        if (watched.current.has(a.getId())) continue;
        watched.current.add(a.getId());
        a.addPushTokenListener(() => void report());
      }
      await report();
    };

    void tick();
    const timer = setInterval(() => void tick(), REFRESH_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void tick());
    return () => {
      stopped = true;
      clearInterval(timer);
      sub.remove();
    };
  }, [loadToday, revision, entries.length, enabled]);
}
