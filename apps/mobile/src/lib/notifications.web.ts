import { useSyncExternalStore } from 'react';
import { DEFAULT_NOTIFICATION_PREFS, type NotificationPrefs, type NotificationType, type PlayerSummary } from '@player-radar/shared';

// Push alerts are iOS-only for now: the web build gets inert versions.
export type PermissionState = 'granted' | 'denied' | 'undetermined';
const noop = () => () => {};
export const useNotificationPrefs = (): NotificationPrefs => useSyncExternalStore(noop, () => DEFAULT_NOTIFICATION_PREFS);
export function setNotificationPref(_key: NotificationType, _on: boolean) {}
export const getPermission = async (): Promise<PermissionState> => 'denied';
export const askPermission = getPermission;
export const usePermission = (): [PermissionState | undefined, (p: PermissionState) => void] => ['denied', () => {}];
export function usePushRegistration(_: { signedIn: boolean; guestPlayers: PlayerSummary[] }) {}
export async function unregisterPush() {}
