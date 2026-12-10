interface Entry<T> {
  value: T;
  expires: number;
}

/** Tiny TTL cache with in-flight request de-duplication. */
export class TtlCache {
  private store = new Map<string, Entry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();

  constructor(private maxEntries = 500) {}

  async get<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const hit = this.store.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    const pending = this.inflight.get(key);
    if (pending) return pending as Promise<T>;

    const p = load()
      .then((value) => {
        this.store.set(key, { value, expires: Date.now() + ttlMs });
        if (this.store.size > this.maxEntries) {
          const oldest = this.store.keys().next().value;
          if (oldest !== undefined) this.store.delete(oldest);
        }
        return value;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  /**
   * Stale-while-revalidate: an entry that expired less than maxStaleMs ago is returned at once while
   * a refresh runs in the background (shared with any other caller). Older or missing entries wait for the load.
   */
  async getStale<T>(key: string, ttlMs: number, maxStaleMs: number, load: () => Promise<T>): Promise<T> {
    const hit = this.store.get(key);
    const now = Date.now();
    if (hit && hit.expires <= now && now - hit.expires < maxStaleMs) {
      this.get(key, ttlMs, load).catch((err) => console.warn(`Background refresh failed for ${key}:`, (err as Error).message));
      return hit.value as T;
    }
    return this.get(key, ttlMs, load);
  }

  /** A live (unexpired) entry exists for this key. */
  has(key: string): boolean {
    const hit = this.store.get(key);
    return !!hit && hit.expires > Date.now();
  }

  clear() {
    this.store.clear();
  }
}
