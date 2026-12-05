/** Web (Expo web / local preview only): plain localStorage. */
const ls = () => (typeof window === 'undefined' ? null : window.localStorage);

export const kv = {
  get: (key: string): string | null => ls()?.getItem(key) ?? null,
  set: (key: string, value: string): void => ls()?.setItem(key, value),
  remove: (key: string): void => ls()?.removeItem(key),
  keys: (): string[] => Object.keys(ls() ?? {}),
};

export const secure = {
  get: async (key: string) => kv.get(key),
  set: async (key: string, value: string) => kv.set(key, value),
  remove: async (key: string) => kv.remove(key),
};
