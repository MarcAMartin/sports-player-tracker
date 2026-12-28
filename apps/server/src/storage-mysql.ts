import { createHash } from 'node:crypto';
import mysql, { type Pool, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import type { WatchlistEntry } from '@player-radar/shared';
import type { PushDevice, PushStore, SessionStore, Storage, StoredSession, StoredUser, UserStore, WatchlistStore } from './storage';
import type { WebSubscription } from './webpush';

interface UserRow extends RowDataPacket {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  created_at: Date;
}

interface SessionRow extends RowDataPacket {
  token_hash: string;
  user_id: string;
  created_at: Date;
  expires_at: Date;
}

interface WatchRow extends RowDataPacket {
  league: string;
  player_id: string;
  sport: string;
  name: string;
  short_name: string | null;
  headshot: string | null;
  position: string | null;
  jersey: string | null;
  team_id: string | null;
  team_name: string | null;
  team_abbr: string | null;
  team_logo: string | null;
  team_color: string | null;
  added_at: Date;
}

interface PushRow extends RowDataPacket {
  token: string;
  platform: 'ios' | 'android' | 'web';
  env: 'sandbox' | 'production' | 'web';
  user_id: string | null;
  prefs: unknown;
  players: unknown;
  teams: unknown;
  games: unknown;
  sub: unknown;
  updated_at: Date;
}

const opt = (v: string | null) => v ?? undefined;
const json = <T>(v: unknown, fallback: T): T => {
  if (v == null) return fallback;
  if (typeof v === 'string') {
    try {
      return JSON.parse(v) as T;
    } catch {
      return fallback;
    }
  }
  return v as T;
};

const toUser = (r: UserRow): StoredUser => ({
  id: r.id,
  email: r.email,
  name: r.name,
  passwordHash: r.password_hash,
  createdAt: r.created_at.toISOString(),
});

const toSession = (r: SessionRow): StoredSession => ({
  tokenHash: r.token_hash,
  userId: r.user_id,
  createdAt: r.created_at.toISOString(),
  expiresAt: r.expires_at.toISOString(),
});

const toEntry = (r: WatchRow): WatchlistEntry => ({
  id: r.player_id,
  sport: r.sport,
  league: r.league,
  name: r.name,
  shortName: opt(r.short_name),
  headshot: opt(r.headshot),
  position: opt(r.position),
  jersey: opt(r.jersey),
  team:
    r.team_id && r.team_name
      ? { id: r.team_id, name: r.team_name, abbreviation: opt(r.team_abbr), logo: opt(r.team_logo), color: opt(r.team_color) }
      : undefined,
  addedAt: r.added_at.toISOString(),
});

/** MySQL storage. Expects the tables from db/schema.sql. */
export function createMysqlStorage(databaseUrl: string): Storage & { check(): Promise<void> } {
  // timezone 'Z' keeps DATETIME values in UTC both ways.
  const pool: Pool = mysql.createPool({ uri: databaseUrl, connectionLimit: 10, timezone: 'Z', charset: 'utf8mb4' });

  const users: UserStore = {
    async findByEmail(email) {
      const [rows] = await pool.execute<UserRow[]>('SELECT * FROM users WHERE email = ?', [email]);
      return rows[0] && toUser(rows[0]);
    },
    async findById(id) {
      const [rows] = await pool.execute<UserRow[]>('SELECT * FROM users WHERE id = ?', [id]);
      return rows[0] && toUser(rows[0]);
    },
    async create(u) {
      try {
        await pool.execute('INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)', [
          u.id,
          u.email,
          u.name,
          u.passwordHash,
          new Date(u.createdAt),
        ]);
        return true;
      } catch (err) {
        if ((err as { code?: string }).code === 'ER_DUP_ENTRY') return false;
        throw err;
      }
    },
    async update(id, patch) {
      const sets: string[] = [];
      const values: string[] = [];
      if (patch.name !== undefined) {
        sets.push('name = ?');
        values.push(patch.name);
      }
      if (patch.passwordHash !== undefined) {
        sets.push('password_hash = ?');
        values.push(patch.passwordHash);
      }
      if (sets.length) await pool.execute(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...values, id]);
      return users.findById(id);
    },
    async delete(id) {
      // Sessions and watchlist rows go with it (ON DELETE CASCADE).
      await pool.execute('DELETE FROM users WHERE id = ?', [id]);
    },
  };

  const sessions: SessionStore = {
    async create(s) {
      await pool.execute('DELETE FROM sessions WHERE expires_at <= ?', [new Date()]);
      await pool.execute('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [
        s.tokenHash,
        s.userId,
        new Date(s.createdAt),
        new Date(s.expiresAt),
      ]);
    },
    async find(tokenHash) {
      const [rows] = await pool.execute<SessionRow[]>('SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?', [tokenHash, new Date()]);
      return rows[0] && toSession(rows[0]);
    },
    async extend(tokenHash, expiresAt) {
      await pool.execute('UPDATE sessions SET expires_at = ? WHERE token_hash = ?', [new Date(expiresAt), tokenHash]);
    },
    async delete(tokenHash) {
      await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    },
    async deleteForUser(userId) {
      await pool.execute('DELETE FROM sessions WHERE user_id = ?', [userId]);
    },
  };

  const watchlists: WatchlistStore = {
    async all() {
      // One row per player: the most recently saved copy of their details.
      const [rows] = await pool.query<WatchRow[]>(
        `SELECT w.* FROM watchlist w
           JOIN (SELECT league, player_id, MAX(added_at) AS added_at FROM watchlist GROUP BY league, player_id) latest
             USING (league, player_id, added_at)`,
      );
      const seen = new Map<string, WatchlistEntry>();
      for (const e of rows.map(toEntry)) seen.set(`${e.league}:${e.id}`, e);
      return [...seen.values()];
    },
    async list(userId) {
      const [rows] = await pool.execute<WatchRow[]>(
        'SELECT * FROM watchlist WHERE user_id = ? ORDER BY added_at DESC, player_id',
        [userId],
      );
      return rows.map(toEntry);
    },
    async add(userId, p) {
      // Re-adding a player refreshes their details but keeps the original added_at.
      await pool.execute<ResultSetHeader>(
        `INSERT INTO watchlist
           (user_id, league, player_id, sport, name, short_name, headshot, position, jersey,
            team_id, team_name, team_abbr, team_logo, team_color, added_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           sport = VALUES(sport), name = VALUES(name), short_name = VALUES(short_name),
           headshot = VALUES(headshot), position = VALUES(position), jersey = VALUES(jersey),
           team_id = VALUES(team_id), team_name = VALUES(team_name), team_abbr = VALUES(team_abbr),
           team_logo = VALUES(team_logo), team_color = VALUES(team_color)`,
        [
          userId,
          p.league,
          String(p.id),
          p.sport,
          p.name,
          p.shortName ?? null,
          p.headshot ?? null,
          p.position ?? null,
          p.jersey ?? null,
          p.team?.id ?? null,
          p.team?.name ?? null,
          p.team?.abbreviation ?? null,
          p.team?.logo ?? null,
          p.team?.color ?? null,
          new Date(),
        ],
      );
      return watchlists.list(userId);
    },
    async remove(userId, league, id) {
      await pool.execute('DELETE FROM watchlist WHERE user_id = ? AND league = ? AND player_id = ?', [userId, league, id]);
      return watchlists.list(userId);
    },
  };

  // Created on first use, so an older database needs no migration step.
  let sentTable: Promise<unknown> | null = null;
  const ensureSent = () =>
    (sentTable ??= pool
      .query('CREATE TABLE IF NOT EXISTS push_sent (id CHAR(64) NOT NULL, sent_at DATETIME(3) NOT NULL, PRIMARY KEY (id), KEY idx_push_sent_at (sent_at)) ENGINE=InnoDB')
      .catch((err) => {
        sentTable = null;
        throw err;
      }));

  const push: PushStore = {
    async claim(id) {
      await ensureSent();
      const [res] = await pool.execute<ResultSetHeader>('INSERT IGNORE INTO push_sent (id, sent_at) VALUES (?, ?)', [
        createHash('sha256').update(id).digest('hex'),
        new Date(),
      ]);
      return res.affectedRows === 1;
    },
    async pruneClaims(ms) {
      await ensureSent();
      await pool.execute('DELETE FROM push_sent WHERE sent_at < ?', [new Date(Date.now() - ms)]);
    },
    async upsert(d) {
      await pool.execute(
        `INSERT INTO push_devices (token, platform, env, user_id, prefs, players, teams, games, sub, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE platform = VALUES(platform), env = VALUES(env), user_id = VALUES(user_id),
           prefs = VALUES(prefs), players = VALUES(players), teams = VALUES(teams), games = VALUES(games), sub = VALUES(sub), updated_at = VALUES(updated_at)`,
        [d.token, d.platform, d.env, d.userId ?? null, JSON.stringify(d.prefs), JSON.stringify(d.players), JSON.stringify(d.teams ?? []), JSON.stringify(d.games ?? []), d.sub ? JSON.stringify(d.sub) : null, new Date(), new Date(d.updatedAt)],
      );
    },
    async remove(token) {
      await pool.execute('DELETE FROM push_devices WHERE token = ?', [token]);
    },
    async list() {
      const [rows] = await pool.query<PushRow[]>('SELECT * FROM push_devices');
      return rows.map(
        (r): PushDevice => ({
          token: r.token,
          platform: r.platform,
          env: r.env,
          userId: opt(r.user_id),
          prefs: json(r.prefs, {} as PushDevice['prefs']),
          players: json(r.players, []),
          teams: json(r.teams, []),
          games: json(r.games, []),
          sub: json<WebSubscription | undefined>(r.sub, undefined),
          updatedAt: r.updated_at.toISOString(),
        }),
      );
    },
  };

  return {
    kind: 'mysql',
    users,
    sessions,
    watchlists,
    push,
    /** Fails fast at startup if the database or a table is missing. */
    async check() {
      for (const t of ['users', 'sessions', 'watchlist', 'push_devices']) await pool.query(`SELECT 1 FROM \`${t}\` LIMIT 1`);
    },
    close: () => pool.end(),
  };
}
