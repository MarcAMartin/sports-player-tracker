import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import type { PlayerSummary, WatchlistEntry } from '@player-radar/shared';
import type { WatchlistStore } from './storage';
import { JsonFile } from './store';

/** One watchlist JSON file per user, stored on the machine running the server. */
export class Watchlists implements WatchlistStore {
  private files = new Map<string, JsonFile<WatchlistEntry[]>>();

  constructor(private dataDir: string) {}

  private file(userId: string) {
    if (!/^[a-zA-Z0-9_-]+$/.test(userId)) throw new Error('Invalid user id');
    let f = this.files.get(userId);
    if (!f) {
      f = new JsonFile(path.join(this.dataDir, 'watchlists', `${userId}.json`), () => []);
      this.files.set(userId, f);
    }
    return f;
  }

  /** Removes the user's watchlist file. */
  async clear(userId: string): Promise<void> {
    await this.file(userId).write([]);
    this.files.delete(userId);
    await rm(path.join(this.dataDir, 'watchlists', `${userId}.json`), { force: true });
  }

  list(userId: string): Promise<WatchlistEntry[]> {
    return this.file(userId).read();
  }

  async add(userId: string, p: PlayerSummary): Promise<WatchlistEntry[]> {
    const list = [...(await this.list(userId))];
    const existing = list.findIndex((e) => e.id === p.id && e.league === p.league);
    const entry: WatchlistEntry = {
      id: String(p.id),
      sport: p.sport,
      league: p.league,
      name: p.name,
      shortName: p.shortName,
      headshot: p.headshot,
      position: p.position,
      jersey: p.jersey,
      team: p.team,
      addedAt: existing >= 0 ? list[existing].addedAt : new Date().toISOString(),
    };
    if (existing >= 0) list[existing] = entry;
    else list.unshift(entry);
    await this.file(userId).write(list);
    return list;
  }

  async all(): Promise<WatchlistEntry[]> {
    const names = await readdir(path.join(this.dataDir, 'watchlists')).catch(() => [] as string[]);
    const lists = await Promise.all(names.filter((n) => n.endsWith('.json')).map((n) => this.list(n.slice(0, -5)).catch(() => [])));
    const seen = new Map<string, WatchlistEntry>();
    for (const e of lists.flat()) seen.set(`${e.league}:${e.id}`, e);
    return [...seen.values()];
  }

  async remove(userId: string, league: string, id: string): Promise<WatchlistEntry[]> {
    const list = (await this.list(userId)).filter((e) => !(e.id === id && e.league === league));
    await this.file(userId).write(list);
    return list;
  }
}
