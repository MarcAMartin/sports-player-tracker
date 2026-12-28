import path from 'node:path';
import type { FollowedGame, FollowedTeam, NotificationPrefs, PlayerSummary, User, WatchlistEntry } from '@player-radar/shared';
import { JsonFile } from './store';
import { Watchlists } from './watchlist';
import type { WebSubscription } from './webpush';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface UserStore {
  findByEmail(email: string): Promise<StoredUser | undefined>;
  findById(id: string): Promise<StoredUser | undefined>;
  /** Returns false (and stores nothing) if the email is already taken. */
  create(user: StoredUser): Promise<boolean>;
  update(id: string, patch: Partial<Pick<StoredUser, 'name' | 'passwordHash'>>): Promise<StoredUser | undefined>;
  /** Deletes the user with their sessions and watchlist. */
  delete(id: string): Promise<void>;
}

export interface SessionStore {
  /** Adds a session and drops expired ones. */
  create(session: StoredSession): Promise<void>;
  /** An unexpired session with this token hash. */
  find(tokenHash: string): Promise<StoredSession | undefined>;
  extend(tokenHash: string, expiresAt: string): Promise<void>;
  delete(tokenHash: string): Promise<void>;
  deleteForUser(userId: string): Promise<void>;
}

export interface WatchlistStore {
  list(userId: string): Promise<WatchlistEntry[]>;
  add(userId: string, p: PlayerSummary): Promise<WatchlistEntry[]>;
  remove(userId: string, league: string, id: string): Promise<WatchlistEntry[]>;
  /** Every player anyone tracks, once each (for the Player Watch warm-up). */
  all(): Promise<WatchlistEntry[]>;
}

/** A phone (or browser) registered for push alerts. */
export interface PushDevice {
  /** APNs/FCM token, or webToken(endpoint) for a browser. */
  token: string;
  platform: 'ios' | 'android' | 'web';
  env: 'sandbox' | 'production' | 'web';
  /** A browser's push subscription (platform 'web'). */
  sub?: WebSubscription;
  /** Set when the device is signed in: alerts follow the account's watchlist. */
  userId?: string;
  prefs: NotificationPrefs;
  /** The guest's tracked players (ignored when userId is set). */
  players: PlayerSummary[];
  /** Teams followed on this device: an alert when each of their games starts. */
  teams?: FollowedTeam[];
  /** Single games followed on this device: an alert when each starts. */
  games?: FollowedGame[];
  updatedAt: string;
}

export interface PushStore {
  upsert(device: PushDevice): Promise<void>;
  remove(token: string): Promise<void>;
  list(): Promise<PushDevice[]>;
  /**
   * Records that the alert `id` went to a device; true only for the first caller. Shared by every
   * server process on the same database, so a second copy of the server never sends it again.
   */
  claim?(id: string): Promise<boolean>;
  /** Drops claims older than `ms`. */
  pruneClaims?(ms: number): Promise<void>;
}

/** Where users, sessions and watchlists live: JSON files (default) or MySQL. */
export interface Storage {
  kind: 'json' | 'mysql';
  users: UserStore;
  sessions: SessionStore;
  watchlists: WatchlistStore;
  push: PushStore;
  close?(): Promise<void>;
}

const alive = (s: StoredSession, now = Date.now()) => new Date(s.expiresAt).getTime() > now;

/** JSON files in dataDir: users.json, sessions.json and watchlists/<userId>.json. */
export function createFileStorage(dataDir: string): Storage {
  const users = new JsonFile<StoredUser[]>(path.join(dataDir, 'users.json'), () => []);
  const sessions = new JsonFile<StoredSession[]>(path.join(dataDir, 'sessions.json'), () => []);
  const watchlists = new Watchlists(dataDir);
  const devices = new JsonFile<PushDevice[]>(path.join(dataDir, 'push-devices.json'), () => []);

  return {
    kind: 'json',
    users: {
      findByEmail: async (email) => (await users.read()).find((u) => u.email === email),
      findById: async (id) => (await users.read()).find((u) => u.id === id),
      async create(user) {
        const list = await users.read();
        if (list.some((u) => u.email === user.email)) return false;
        await users.write([...list, user]);
        return true;
      },
      async update(id, patch) {
        const list = await users.read();
        const i = list.findIndex((u) => u.id === id);
        if (i < 0) return undefined;
        const next = [...list];
        next[i] = { ...list[i], ...patch };
        await users.write(next);
        return next[i];
      },
      async delete(id) {
        await watchlists.clear(id);
        await devices.write((await devices.read()).filter((d) => d.userId !== id));
        await sessions.write((await sessions.read()).filter((s) => s.userId !== id));
        await users.write((await users.read()).filter((u) => u.id !== id));
      },
    },
    sessions: {
      async create(session) {
        await sessions.write([...(await sessions.read()).filter((s) => alive(s)), session]);
      },
      find: async (tokenHash) => (await sessions.read()).find((s) => s.tokenHash === tokenHash && alive(s)),
      async extend(tokenHash, expiresAt) {
        await sessions.write((await sessions.read()).map((s) => (s.tokenHash === tokenHash ? { ...s, expiresAt } : s)));
      },
      async delete(tokenHash) {
        await sessions.write((await sessions.read()).filter((s) => s.tokenHash !== tokenHash));
      },
      async deleteForUser(userId) {
        await sessions.write((await sessions.read()).filter((s) => s.userId !== userId));
      },
    },
    watchlists,
    push: {
      async upsert(device) {
        await devices.write([...(await devices.read()).filter((d) => d.token !== device.token), device]);
      },
      async remove(token) {
        await devices.write((await devices.read()).filter((d) => d.token !== token));
      },
      list: () => devices.read(),
    },
  };
}
