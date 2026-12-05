import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PlayerSummary, WatchlistEntry } from '@player-radar/shared';

/** The watchlist is a single JSON file on the machine running the server. */
export class WatchlistStore {
  private file: string;
  private entries: WatchlistEntry[] | null = null;
  private writing: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.file = path.join(dataDir, 'watchlist.json');
  }

  async list(): Promise<WatchlistEntry[]> {
    if (!this.entries) {
      try {
        this.entries = JSON.parse(await readFile(this.file, 'utf8'));
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
        this.entries = [];
      }
    }
    return this.entries!;
  }

  async add(p: PlayerSummary): Promise<WatchlistEntry[]> {
    const list = await this.list();
    const existing = list.findIndex((e) => e.id === p.id && e.league === p.league);
    const entry: WatchlistEntry = {
      id: p.id,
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
    await this.save();
    return list;
  }

  async remove(league: string, id: string): Promise<WatchlistEntry[]> {
    const list = await this.list();
    this.entries = list.filter((e) => !(e.id === id && e.league === league));
    await this.save();
    return this.entries;
  }

  private save(): Promise<void> {
    // Serialize writes and write atomically so a crash never leaves a half-written file.
    this.writing = this.writing.then(async () => {
      await mkdir(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      await writeFile(tmp, JSON.stringify(this.entries, null, 2));
      await rename(tmp, this.file);
    });
    return this.writing;
  }
}
