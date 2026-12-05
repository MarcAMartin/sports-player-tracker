import type {
  FeedCard,
  GameLog,
  League,
  NewsItem,
  PlayerDetail,
  PlayerRef,
  PlayerSummary,
  Roster,
  TeamRef,
  WatchlistEntry,
} from './types';

export interface ApiClientOptions {
  baseUrl: string;
  /** Optional shared secret, sent as `Authorization: Bearer <token>` when the server requires it. */
  token?: string;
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

export function createApiClient({ baseUrl, token, fetchImpl }: ApiClientOptions) {
  const root = baseUrl.replace(/\/+$/, '');
  const doFetch = fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (init.body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    let res: Response;
    try {
      res = await doFetch(`${root}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
    } catch (err) {
      throw new ApiRequestError(
        `Can't reach the Player Radar server at ${root}. Is it running? (${(err as Error).message})`,
        0,
      );
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : undefined;
    if (!res.ok) throw new ApiRequestError(data?.error ?? `Request failed (${res.status})`, res.status);
    return data as T;
  }

  const p = (ref: PlayerRef) =>
    `/api/players/${encodeURIComponent(ref.sport)}/${encodeURIComponent(ref.league)}/${encodeURIComponent(ref.id)}`;

  return {
    baseUrl: root,
    health: () => request<{ ok: boolean; version: string }>('/api/health'),
    leagues: () => request<League[]>('/api/leagues'),
    search: (q: string, league?: string) =>
      request<PlayerSummary[]>(`/api/search?q=${encodeURIComponent(q)}${league ? `&league=${encodeURIComponent(league)}` : ''}`),
    player: (ref: PlayerRef) => request<PlayerDetail>(p(ref)),
    gamelog: (ref: PlayerRef) => request<GameLog>(`${p(ref)}/gamelog`),
    teams: (league: string) => request<TeamRef[]>(`/api/leagues/${encodeURIComponent(league)}/teams`),
    roster: (league: string, teamId: string) =>
      request<Roster>(`/api/leagues/${encodeURIComponent(league)}/teams/${encodeURIComponent(teamId)}/roster`),
    news: (league?: string) => request<NewsItem[]>(`/api/news${league ? `?league=${encodeURIComponent(league)}` : ''}`),
    watchlist: () => request<WatchlistEntry[]>('/api/watchlist'),
    follow: (player: PlayerSummary) =>
      request<WatchlistEntry[]>('/api/watchlist', { method: 'POST', body: JSON.stringify(player) }),
    unfollow: (ref: PlayerRef) =>
      request<WatchlistEntry[]>(`/api/watchlist/${encodeURIComponent(ref.league)}/${encodeURIComponent(ref.id)}`, {
        method: 'DELETE',
      }),
    feed: () => request<FeedCard[]>('/api/feed'),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export function playerKey(ref: PlayerRef): string {
  return `${ref.league}:${ref.id}`;
}
