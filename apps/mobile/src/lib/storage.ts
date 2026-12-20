import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';
import { AppState } from 'react-native';

/**
 * Device storage (native). `kv` is synchronous so the shared hooks can read it during render;
 * the session token goes in the Keychain / Keystore instead.
 */
export const kv = {
  get: (key: string): string | null => Storage.getItemSync(key),
  set: (key: string, value: string): void => Storage.setItemSync(key, value),
  remove: (key: string): void => {
    Storage.removeItemSync(key);
  },
  keys: (): string[] => Storage.getAllKeysSync(),
};

/**
 * Readable once the phone has been unlocked after a restart, so a notification or widget that wakes
 * the app in the background while the phone is locked can still read the session. (The default,
 * "while unlocked", made those wake-ups fail and sign the user out.)
 */
const KEYCHAIN = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

/** Resolves the next time the app comes to the foreground (right away if it already is). */
function whenActive(): Promise<void> {
  if (AppState.currentState === 'active') return Promise.resolve();
  return new Promise((resolve) => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        sub.remove();
        resolve();
      }
    });
  });
}

export const secure = {
  /**
   * A read can fail while the phone is locked (older entries were saved "while unlocked"). Then wait
   * until the app is in the foreground and try once more, instead of treating it as signed out.
   */
  get: async (key: string): Promise<string | null> => {
    try {
      return await SecureStore.getItemAsync(key, KEYCHAIN);
    } catch {
      await whenActive();
      return SecureStore.getItemAsync(key, KEYCHAIN);
    }
  },
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value, KEYCHAIN),
  remove: (key: string) => SecureStore.deleteItemAsync(key, KEYCHAIN),
};
