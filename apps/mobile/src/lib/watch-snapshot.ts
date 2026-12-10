import type { TimelineEvent, TodayGame, WatchlistEntry } from '@player-radar/shared';
import { kv } from './storage';

/**
 * The last Player Watch the phone showed, so a cold launch paints it at once while fresh data loads.
 * Kept per account ('guest' for guests): another account's copy is never shown.
 */
export interface WatchSnapshot {
  owner: string;
  /** When it was saved (ms). */
  at: number;
  entries: WatchlistEntry[];
  timeline?: TimelineEvent[];
  today?: TodayGame[];
}

const KEY = 'statline.watch.snapshot';
/** Older than this, the copy is too stale to be worth showing. */
const MAX_AGE_MS = 3 * 86_400_000;

export function loadSnapshot(owner: string): WatchSnapshot | undefined {
  try {
    const raw = kv.get(KEY);
    if (!raw) return undefined;
    const s = JSON.parse(raw) as WatchSnapshot;
    return s.owner === owner && Date.now() - s.at < MAX_AGE_MS ? s : undefined;
  } catch {
    return undefined;
  }
}

export function saveSnapshot(s: WatchSnapshot) {
  try {
    kv.set(KEY, JSON.stringify(s));
  } catch {
    // Storage full or unavailable: the next launch just loads from the network.
  }
}
