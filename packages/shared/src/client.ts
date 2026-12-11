import type {
  AuthChallenge,
  BoxScore,
  AuthSession,
  FeedCard,
  TimelineEvent,
  TodayGame,
  ScoreboardGame,
  InjuryItem,
  UpcomingGame,
  ScheduleGame,
  GameLines,
  User,
  GameLog,
  Leaderboard,
  TrendingBoard,
  PlayerInsight,
  CareerStats,
  TeamTrending,
  TeamSchedule,
  Standings,
  Bracket,
  League,
  PlayerDetail,
  PlayerRef,
  PlayerSummary,
  Roster,
  TeamRef,
  WatchlistEntry,
} from './types';
import type { LiveActivityRegistration, PushRegistration, WebPushRegistration } from './notifications';

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns the current session token (sent as `Authorization: Bearer <token>`). */
  getToken?: () => string | null | undefined;
  /** Called when the server rejects the session (401) so the app can return to the login screen. */
  onUnauthorized?: () => void;
  /** Abort requests that take longer than this, so a blocked connection shows an error instead of spinning forever. */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export function createApiClient({ baseUrl, getToken, onUnauthorized, timeoutMs = 15_000, fetchImpl }: ApiClientOptions) {
  const root = baseUrl.replace(/\/+$/, '');
  const doFetch = fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (init.body) headers['Content-Type'] = 'application/json';
    const token = getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await doFetch(`${root}${path}`, {
        ...init,
        signal: init.signal ?? controller.signal,
        headers: { ...headers, ...(init.headers as Record<string, string>) },
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError' && init.signal?.aborted) throw err;
      const reason = controller.signal.aborted ? `no answer after ${Math.round(timeoutMs / 1000)}s` : (err as Error).message;
      throw new ApiRequestError(`Can't reach the StatLine server${root ? ` at ${root}` : ''}. Is it running? (${reason})`, 0);
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text();
    let data: { error?: string } | undefined;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      // A proxy in front of the API (e.g. the website's /api forwarding) answers with HTML/text when the server is down.
      if (res.status >= 500) throw new ApiRequestError(`Can't reach the StatLine server. Is it running? (HTTP ${res.status})`, 0);
      throw new ApiRequestError(`Unexpected response from ${root}${path} (${res.status}). Is the API URL right?`, res.status);
    }
    if (res.status === 401 && token) onUnauthorized?.();
    if (!res.ok) throw new ApiRequestError(data?.error ?? `Request failed (${res.status})`, res.status);
    return data as T;
  }

  const p = (ref: PlayerRef) =>
    `/api/players/${encodeURIComponent(ref.sport)}/${encodeURIComponent(ref.league)}/${encodeURIComponent(ref.id)}`;

  return {
    baseUrl: root,
    health: () => request<{ ok: boolean; version: string; email: 'smtp' | 'console' }>('/api/health'),
    leagues: () => request<League[]>('/api/leagues'),
    search: (q: string, league?: string, signal?: AbortSignal) =>
      request<PlayerSummary[]>(`/api/search?q=${encodeURIComponent(q)}${league ? `&league=${encodeURIComponent(league)}` : ''}`, {
        signal,
      }),
    player: (ref: PlayerRef) => request<PlayerDetail>(p(ref)),
    gamelog: (ref: PlayerRef) => request<GameLog>(`${p(ref)}/gamelog`),
    /** A short read on the player's form, profile and buzz (StatLine Player Insight). */
    insight: (ref: PlayerRef) => request<PlayerInsight>(`${p(ref)}/insight`),
    /** Season-by-season career stats, one table per stat category. */
    career: (ref: PlayerRef) => request<CareerStats>(`${p(ref)}/career`),
    /** The top 25 in the league for one of a player's season stat tiles, plus that player when they rank lower. */
    leaders: (ref: PlayerRef, stat: string) =>
      request<Leaderboard>(
        `/api/leaders/${encodeURIComponent(ref.sport)}/${encodeURIComponent(ref.league)}/${encodeURIComponent(stat)}?player=${encodeURIComponent(ref.id)}`,
      ),
    /** The week's top 25 trending players, in one league or all of them. */
    trending: (league?: string, signal?: AbortSignal) =>
      request<TrendingBoard>(`/api/trending${league ? `?league=${encodeURIComponent(league)}` : ''}`, { signal }),
    /** Both teams' players ranked by the week's trend score, for a game preview. */
    teamTrending: (league: string, teamIds: string[]) =>
      request<TeamTrending[]>(`/api/trending/teams?league=${encodeURIComponent(league)}&teams=${teamIds.map(encodeURIComponent).join(',')}`),
    teams: (league: string) => request<TeamRef[]>(`/api/leagues/${encodeURIComponent(league)}/teams`),
    /** A team's season schedule with results and record. */
    teamSchedule: (league: string, teamId: string) =>
      request<TeamSchedule>(`/api/leagues/${encodeURIComponent(league)}/teams/${encodeURIComponent(teamId)}/schedule`),
    /** Conference / division / league tables. */
    standings: (league: string) => request<Standings>(`/api/leagues/${encodeURIComponent(league)}/standings`),
    /** Knockouts in play or just finished (NBA Cup, playoffs, March Madness …). */
    brackets: (league: string) => request<Bracket[]>(`/api/leagues/${encodeURIComponent(league)}/brackets`),
    /** Every game in a month (YYYYMM). */
    leagueMonth: (league: string, month: string) =>
      request<ScoreboardGame[]>(`/api/leagues/${encodeURIComponent(league)}/schedule?month=${encodeURIComponent(month)}`),
    roster: (league: string, teamId: string) =>
      request<Roster>(`/api/leagues/${encodeURIComponent(league)}/teams/${encodeURIComponent(teamId)}/roster`),
    upcoming: (ref: PlayerRef) => request<UpcomingGame[]>(`${p(ref)}/upcoming`),
    lines: (sport: string, league: string, eventIds: string[]) =>
      request<GameLines[]>(`/api/lines/${encodeURIComponent(sport)}/${encodeURIComponent(league)}?ids=${eventIds.map(encodeURIComponent).join(',')}`),
    /** Latest headlines per league (newest first, up to 10 each). */
    gameDays: (leagues?: string[]) => request<Record<string, string[]>>(`/api/game-days${leagues?.length ? `?leagues=${leagues.map(encodeURIComponent).join(',')}` : ''}`),
    injuries: (leagues: string[]) => request<InjuryItem[]>(`/api/injuries?leagues=${leagues.map(encodeURIComponent).join(',')}`),
    /** Every game on a day (YYYYMMDD), optionally only some leagues. */
    scoreboard: (date: string, leagues?: string[], signal?: AbortSignal) =>
      request<ScoreboardGame[]>(
        `/api/scoreboard?date=${encodeURIComponent(date)}${leagues?.length ? `&leagues=${leagues.map(encodeURIComponent).join(',')}` : ''}`,
        { signal },
      ),
    boxScore: (ref: { sport: string; league: string; eventId: string }) =>
      request<BoxScore>(
        `/api/games/${encodeURIComponent(ref.sport)}/${encodeURIComponent(ref.league)}/${encodeURIComponent(ref.eventId)}`,
      ),
    watchlist: () => request<WatchlistEntry[]>('/api/watchlist'),
    follow: (player: PlayerSummary) =>
      request<WatchlistEntry[]>('/api/watchlist', { method: 'POST', body: JSON.stringify(player) }),
    unfollow: (ref: PlayerRef) =>
      request<WatchlistEntry[]>(`/api/watchlist/${encodeURIComponent(ref.league)}/${encodeURIComponent(ref.id)}`, {
        method: 'DELETE',
      }),
    feed: () => request<FeedCard[]>('/api/feed'),
    timeline: () => request<TimelineEvent[]>('/api/timeline'),
    /** Games in a window (default on the server: last 24h to next 48h). */
    today: (window?: { from: string; to: string }) =>
      request<TodayGame[]>(`/api/today${window ? `?from=${encodeURIComponent(window.from)}&to=${encodeURIComponent(window.to)}` : ''}`),
    /** The tracked players' next games, merged and soonest first. */
    schedule: () => request<ScheduleGame[]>('/api/schedule'),
    /** Guest versions: the tracked list lives in the browser and is sent along. */
    publicFeed: (players: PlayerSummary[]) =>
      request<FeedCard[]>('/api/public/feed', { method: 'POST', body: JSON.stringify({ players }) }),
    publicTimeline: (players: PlayerSummary[]) =>
      request<TimelineEvent[]>('/api/public/timeline', { method: 'POST', body: JSON.stringify({ players }) }),
    publicSchedule: (players: PlayerSummary[]) =>
      request<ScheduleGame[]>('/api/public/schedule', { method: 'POST', body: JSON.stringify({ players }) }),
    publicToday: (players: PlayerSummary[], window?: { from: string; to: string }) =>
      request<TodayGame[]>('/api/public/today', { method: 'POST', body: JSON.stringify({ players, ...window }) }),

    /** Register (or update) this device for push alerts; signed-in devices are tied to the account. */
    registerPush: (body: PushRegistration) => request<{ ok: true }>('/api/push/register', { method: 'POST', body: JSON.stringify(body) }),
    registerLiveActivity: (body: LiveActivityRegistration) =>
      request<{ ok: true }>('/api/live-activity/register', { method: 'POST', body: JSON.stringify(body) }),
    unregisterPush: (token: string) => request<{ ok: true }>('/api/push/unregister', { method: 'POST', body: JSON.stringify({ token }) }),
    /** The VAPID key browsers subscribe with (null when website push is off on the server). */
    webPushKey: () => request<{ key: string | null }>('/api/webpush/key'),
    /** Register (or update) this browser for website push alerts. */
    registerWebPush: (body: WebPushRegistration) => request<{ ok: true }>('/api/webpush/register', { method: 'POST', body: JSON.stringify(body) }),
    unregisterWebPush: (endpoint: string) => request<{ ok: true }>('/api/webpush/unregister', { method: 'POST', body: JSON.stringify({ endpoint }) }),

    auth: {
      signup: (body: { name: string; email: string; password: string }) =>
        request<AuthChallenge>('/api/auth/signup', { method: 'POST', body: JSON.stringify(body) }),
      login: (body: { email: string; password: string }) =>
        request<AuthChallenge>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
      verify: (body: { challengeId: string; code: string }) =>
        request<AuthSession>('/api/auth/verify', { method: 'POST', body: JSON.stringify(body) }),
      resend: (challengeId: string) =>
        request<AuthChallenge>('/api/auth/resend', { method: 'POST', body: JSON.stringify({ challengeId }) }),
      forgot: (email: string) => request<AuthChallenge>('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email }) }),
      reset: (body: { challengeId: string; code: string; password: string }) =>
        request<AuthSession>('/api/auth/reset', { method: 'POST', body: JSON.stringify(body) }),
      me: () => request<User>('/api/auth/me'),
      updateMe: (body: { name: string }) => request<User>('/api/auth/me', { method: 'PATCH', body: JSON.stringify(body) }),
      deleteAccount: (password: string) => request<{ ok: true }>('/api/auth/me', { method: 'DELETE', body: JSON.stringify({ password }) }),
      logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export function playerKey(ref: PlayerRef): string {
  return `${ref.league}:${ref.id}`;
}

/**
 * Holds the current session token in memory so the API client can read it synchronously.
 * The React AuthProvider keeps it in sync with persistent storage.
 */
export interface SessionHolder {
  token: string | null;
  onExpired: () => void;
}

export function createSessionHolder(): SessionHolder {
  return { token: null, onExpired: () => {} };
}
