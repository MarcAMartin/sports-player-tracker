import path from 'node:path';
import type { LiveActivityRegistration, LiveRow, NotificationPrefs } from '@player-radar/shared';
import type { LiveActivityPush, PushSender } from './apns';
import { JsonFile } from './store';

/** What the server remembers about one phone's "Your players live" Live Activity. */
export interface LiveDeviceState {
  /** ActivityKit push-to-start token (iOS 17.2+). */
  startToken?: string;
  /** Update tokens of activities running on the phone (reported by the app). */
  activities: { id: string; token: string; at: number }[];
  /** Games (`league:eventId`) already covered by a start, so a dismissed activity isn't restarted for them. */
  startedGames: string[];
  startedAt?: number;
  /** Content last sent, to skip identical updates. */
  lastHash?: string;
  lastSentAt?: number;
}

const ACTIVITY = 'PlayersLive';
const MAX_ROWS = 6;
const TOKEN = /^[A-Za-z0-9]{32,300}$/;

export type LiveActivityStore = ReturnType<typeof createLiveActivityStore>;

/**
 * Drives one Live Activity per phone: started by push when a tracked player's game goes live
 * (or by the app while it's open), updated as stats change, ended a while after the last final.
 * Kept in a JSON file next to the alert log: it is short-lived state for this server only.
 */
export function createLiveActivityStore(dataDir: string, log: (msg: string) => void = console.log) {
  const file = new JsonFile<Record<string, LiveDeviceState>>(path.join(dataDir, 'live-activities.json'), () => ({}));
  const blank = (): LiveDeviceState => ({ activities: [], startedGames: [] });

  async function register(r: LiveActivityRegistration) {
    if (!TOKEN.test(r.token ?? '')) throw new Error('A valid device token is required');
    const all = await file.read();
    const cur = all[r.token] ?? blank();
    if (r.startToken && TOKEN.test(r.startToken)) cur.startToken = r.startToken;
    if (Array.isArray(r.activities)) {
      const now = Date.now();
      // The app reports every activity it can see: anything it doesn't list has ended.
      cur.activities = r.activities
        .filter((a) => a && typeof a.id === 'string' && TOKEN.test(a.token ?? ''))
        .slice(0, 5)
        .map((a) => ({ id: a.id.slice(0, 100), token: a.token, at: cur.activities.find((x) => x.id === a.id)?.at ?? now }));
      // A fresh activity needs the current content right away.
      if (cur.activities.length) cur.lastHash = undefined;
    }
    all[r.token] = cur;
    await file.write(all);
  }

  /**
   * One worker tick for one phone. `rows` are its players' games that are live or just ended.
   * Returns what it did (for logs and tests).
   */
  async function sync(
    sender: PushSender,
    device: { token: string; env: 'sandbox' | 'production'; prefs: NotificationPrefs },
    rows: LiveRow[],
    now = Date.now(),
  ): Promise<'started' | 'updated' | 'ended' | 'idle'> {
    const all = await file.read();
    const st = all[device.token];
    if (!st) return 'idle';
    const live = rows.filter((r) => r.state === 'in');
    const content = { rows: rows.slice(0, MAX_ROWS), updated: now };
    const hash = JSON.stringify(content.rows);
    const ts = Math.floor(now / 1000);
    const state = { name: ACTIVITY, props: JSON.stringify(content) };
    const save = async () => {
      all[device.token] = st;
      await file.write(all);
    };
    const drop = async (gone: string[]) => {
      if (!gone.length) return;
      st.activities = st.activities.filter((a) => !gone.includes(a.token));
      await save();
    };

    if (device.prefs.liveActivity === false) {
      if (!st.activities.length) return 'idle';
      for (const a of st.activities) await sender.sendLiveActivity(device.env, a.token, { event: 'end', 'content-state': state, timestamp: ts, 'dismissal-date': ts });
      st.activities = [];
      await save();
      return 'ended';
    }

    // Nothing live and nothing that just finished (the worker keeps finals for 20 minutes): end it.
    if (!rows.length) {
      if (!st.activities.length) {
        if (st.startedGames.length) {
          st.startedGames = [];
          await save();
        }
        return 'idle';
      }
      const gone: string[] = [];
      for (const a of st.activities) {
        const res = await sender.sendLiveActivity(device.env, a.token, { event: 'end', 'content-state': state, timestamp: ts, 'dismissal-date': ts + 15 * 60 }, 10);
        if (!res.ok) gone.push(a.token);
      }
      st.activities = [];
      st.startedGames = [];
      st.lastHash = undefined;
      await save();
      log(`live activity: ended for ${device.token.slice(0, 8)}…${gone.length ? ` (${gone.length} already gone)` : ''}`);
      return 'ended';
    }

    if (st.activities.length) {
      if (hash === st.lastHash) return 'idle';
      // ActivityKit throttles frequent high-priority updates: score / status changes get 10, the rest 5.
      const prev = st.lastHash ? (JSON.parse(st.lastHash) as LiveRow[]) : [];
      const bigChange = prev.length !== content.rows.length || content.rows.some((r, i) => r.score !== prev[i]?.score || r.big?.value !== prev[i]?.big?.value);
      const gone: string[] = [];
      for (const a of st.activities) {
        const res = await sender.sendLiveActivity(
          device.env,
          a.token,
          { event: 'update', 'content-state': state, timestamp: ts, 'stale-date': ts + 10 * 60 },
          bigChange ? 10 : 5,
        );
        if (res.gone) gone.push(a.token);
        else if (!res.ok) log(`live activity: APNs ${res.status} ${res.reason ?? ''} on update`);
      }
      st.lastHash = hash;
      st.lastSentAt = now;
      await save();
      await drop(gone);
      return 'updated';
    }

    // No activity running: start one when a game goes live that we haven't started for yet.
    // Row keys are league:playerId:eventId; a game is league:eventId.
    const games = [...new Set(live.map((r) => { const [lg, , ev] = r.key.split(':'); return `${lg}:${ev}`; }))];
    const fresh = games.filter((g) => !st.startedGames.includes(g));
    if (!fresh.length || !st.startToken) return 'idle';
    const top = live[0];
    const res = await sender.sendLiveActivity(
      device.env,
      st.startToken,
      {
        event: 'start',
        'attributes-type': 'LiveActivityAttributes',
        attributes: { url: `statline:/${top.path}` },
        'content-state': state,
        timestamp: ts,
        'stale-date': ts + 10 * 60,
        'input-push-token': 1,
        alert: { title: `${top.name} is live`, body: [top.score, top.status].filter(Boolean).join(' · ') },
      } satisfies LiveActivityPush,
      10,
    );
    if (res.ok) {
      st.startedGames = [...new Set([...st.startedGames, ...games])].slice(-20);
      st.startedAt = now;
      st.lastHash = hash;
      st.lastSentAt = now;
      await save();
      log(`live activity: started on ${device.token.slice(0, 8)}… for ${fresh.join(', ')}`);
      return 'started';
    }
    if (res.gone) st.startToken = undefined;
    log(`live activity: APNs ${res.status} ${res.reason ?? ''} on start`);
    await save();
    return 'idle';
  }

  return { register, sync, read: () => file.read() };
}
