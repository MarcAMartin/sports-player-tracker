import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from 'expo-tracking-transparency';
import { AppState, Platform } from 'react-native';
import { gatherAdConsent } from './consent';

/**
 * Apple's "Allow StatLine to track your activity…" prompt, asked once at launch before the ad SDK starts
 * (App Review checks that it appears on a fresh install). iOS silently skips the prompt unless the app is
 * fully active, and only one system prompt can show at a time, so this waits for the app to be in front
 * and the notification prompt waits for this. Google's EU consent form (consent.ts) comes first, on both platforms.
 */
let asked: Promise<boolean> | null = null;
export function askTracking(): Promise<boolean> {
  asked ??= (async () => {
    await whenActive();
    await gatherAdConsent();
    if (Platform.OS !== 'ios') return false;
    try {
      const current = await getTrackingPermissionsAsync();
      if (current.granted) return true;
      if (!current.canAskAgain) return false;
      await whenActive();
      return (await requestTrackingPermissionsAsync()).granted;
    } catch {
      return false;
    }
  })();
  return asked;
}

/** Resolves once the app is in the foreground, plus a beat for the launch transition to finish. */
function whenActive(): Promise<void> {
  const settle = () => new Promise<void>((r) => setTimeout(r, 600));
  if (AppState.currentState === 'active') return settle();
  return new Promise((resolve) => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      sub.remove();
      void settle().then(resolve);
    });
  });
}
