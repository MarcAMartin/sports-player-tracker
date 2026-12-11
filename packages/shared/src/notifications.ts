import type { FollowedGame } from './followed-games';
import type { PlayerSummary } from './types';

/** The kinds of push alerts StatLine sends. Each one can be switched off in Settings. */
export const NOTIFICATION_TYPES = [
  { key: 'gameStart', label: 'Game about to start', description: '15 minutes before a game with one of your players, and when a team or game you follow starts' },
  { key: 'playerScore', label: 'Your player scores', description: 'Touchdowns, goals and home runs by players you track' },
  { key: 'milestone', label: 'Big stat lines', description: '30-point games, 100-yard days, double-doubles, hat tricks…' },
  { key: 'bigPlay', label: 'Huge plays', description: 'Long plays and late go-ahead or tying scores' },
  { key: 'injury', label: 'In-game injuries', description: 'Someone gets hurt (or returns) in a football game with one of your players' },
  { key: 'closeGame', label: 'Close games', description: 'A tight finish or overtime in your players’ games' },
  { key: 'liveActivity', label: 'Live Activity', description: 'Your players’ live stats on the Lock Screen and Dynamic Island while they play' },
  { key: 'final', label: 'Final scores', description: 'The result and your player’s stat line when a game ends' },
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number]['key'];
export type NotificationPrefs = Record<NotificationType, boolean>;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = Object.fromEntries(
  NOTIFICATION_TYPES.map((t) => [t.key, true]),
) as NotificationPrefs;

/** A team followed with the bell on its team page: an alert when each of its games starts. */
export interface FollowedTeam {
  league: string;
  sport: string;
  id: string;
  name: string;
  abbreviation?: string;
  logo?: string;
  color?: string;
}

/** The most teams one device can follow. */
export const MAX_FOLLOWED_TEAMS = 50;

/** What the app sends to register (or update) this device for push alerts. */
export interface PushRegistration {
  /** The APNs (iOS) or FCM (Android) device token. */
  token: string;
  platform: 'ios' | 'android';
  /** APNs environment: 'sandbox' for development builds, 'production' for TestFlight and the App Store. */
  env: 'sandbox' | 'production';
  prefs: NotificationPrefs;
  /** The tracked players (guests). Signed-in devices use the account's watchlist instead. */
  players: PlayerSummary[];
  /** Teams followed on this device (bell on the team page). */
  teams?: FollowedTeam[];
  /** Single games followed on this device (bell on the match preview). */
  games?: FollowedGame[];
}

/** What the website sends to get alerts through Web Push while no StatLine tab is open. */
export interface WebPushRegistration {
  /** PushSubscription.toJSON() from the browser. */
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } };
  prefs?: Partial<NotificationPrefs>;
  /** The tracked players (guests). Signed-in browsers use the account's watchlist instead. */
  players: PlayerSummary[];
  teams?: FollowedTeam[];
  games?: FollowedGame[];
}

/** The data payload on every StatLine push, used to open the right screen on tap. */
export interface PushData {
  type: NotificationType;
  /** An app path, e.g. /game/football/college-football/401... */
  path?: string;
}

/** What the app sends so the server can drive the "Your players live" Live Activity. */
export interface LiveActivityRegistration {
  /** This phone's APNs device token (the same one sent to /api/push/register). */
  token: string;
  /** ActivityKit push-to-start token (iOS 17.2+): lets the server start the activity. */
  startToken?: string;
  /** Update tokens of the activities running on this phone. */
  activities?: { id: string; token: string }[];
}
