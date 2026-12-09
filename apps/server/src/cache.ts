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

  /** A live (unexpired) entry exists for this key. */
  has(key: string): boolean {
    const hit = this.store.get(key);
    return !!hit && hit.expires > Date.now();
  }

  clear() {
    this.store.clear();
  }
}
