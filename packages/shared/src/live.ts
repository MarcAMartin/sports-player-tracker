import { fantasyPoints } from './fantasy';
import { liveLine } from './format';
import { teamColor } from './theme';
import type { GameCompetitor, PlayerSummary, TodayGame, TodayStatLine } from './types';

/** One tracked player's game, squeezed into a Live Activity / widget row. */
export interface LiveRow {
  /** `${league}:${playerId}:${eventId}` */
  key: string;
  name: string;
  /** Short name for tight spots, e.g. "T. Lawrence". */
  short: string;
  /** The player's team, e.g. "JAX". */
  team: string;
  /** Team color as #rrggbb (readable on dark). */
  color: string;
  state: 'pre' | 'in' | 'post';
  /** "JAX 6 · CHI 0" (the player's team first), or "@ CHI" before the game. */
  score: string;
  /** The player's team is ahead / behind / level (for coloring). */
  lead?: 'up' | 'down' | 'tied';
  /** "11:13 - 2nd", "Final", "8:15 PM". */
  status: string;
  /** "5/12 C/ATT · 38 YDS · 1 TD" ("" before the game or with no stats). */
  line: string;
  /** The single number worth the biggest type: PTS, fantasy (football), goals… */
  big?: { value: string; label: string };
  /** Football fantasy points (PPR), e.g. "12.1". */
  fantasy?: string;
  /** "OUT", "Questionable", "Injured". */
  hurt?: string;
  /** App path to open on tap. */
  path: string;
}

/** Everything the "Your players live" Live Activity and the widget draw. */
export interface LivePlayersState {
  rows: LiveRow[];
  /** ms since epoch the server / app built it. */
  updated: number;
}

export type LiveRowInput = Pick<TodayGame, 'eventId' | 'state' | 'statusText' | 'date' | 'competitors' | 'teamId' | 'stats' | 'injury' | 'didNotPlay'> & {
  player: PlayerSummary;
};

const firstNum = (v?: string) => {
  const n = parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
};

/** A short stat line across categories: up to `max` columns in total. */
export function compactLine(stats: TodayStatLine[], max = 4): string {
  const parts: string[] = [];
  // Most useful category first (the one with the most recorded columns).
  const ordered = [...stats].sort((a, b) => b.values.filter((v) => v && v !== '0').length - a.values.filter((v) => v && v !== '0').length);
  for (const line of ordered) {
    const per = stats.length > 1 ? 2 : max;
    for (const s of liveLine(line.labels, line.values, per)) {
      if (parts.length >= max) break;
      parts.push(`${s.value} ${s.label}`);
    }
  }
  return parts.join(' · ');
}

function bigNumber(sport: string, stats: TodayStatLine[], fantasy?: number): LiveRow['big'] {
  const find = (label: string) => {
    for (const l of stats) {
      const i = l.labels.indexOf(label);
      if (i >= 0) return l.values[i];
    }
    return undefined;
  };
  if (sport === 'football' && fantasy != null) return { value: fantasy.toFixed(1), label: 'FPTS' };
  if (sport === 'basketball' && find('PTS') != null) return { value: find('PTS')!, label: 'PTS' };
  if (sport === 'hockey' || sport === 'soccer') {
    const g = firstNum(find('G'));
    const a = firstNum(find('A'));
    if (g != null) return { value: String(g + (a ?? 0)), label: 'PTS' };
  }
  if (sport === 'baseball') {
    const hab = find('H-AB');
    if (hab) return { value: hab.replace('-', '/'), label: 'H/AB' };
    const k = find('K');
    if (k != null) return { value: k, label: 'K' };
  }
  return undefined;
}

const short = (name: string) => {
  const parts = name.split(/\s+/);
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : name;
};

/** Build a Live Activity / widget row from a tracked player's game. */
export function toLiveRow(g: LiveRowInput): LiveRow {
  const { player } = g;
  const mine = g.competitors.find((c) => c.id === g.teamId) ?? g.competitors[0];
  const opp: GameCompetitor | undefined = g.competitors.find((c) => c !== mine);
  const s = (c?: GameCompetitor) => firstNum(c?.score);
  const lead = g.state === 'pre' || s(mine) == null || s(opp) == null ? undefined : s(mine)! > s(opp)! ? 'up' : s(mine)! < s(opp)! ? 'down' : 'tied';
  const pts = player.sport === 'football' ? fantasyPoints(g.stats) : undefined;
  const status =
    g.state === 'pre'
      ? // A game on another day (the widget shows the next few days when nobody plays today) gets its weekday too.
        new Date(g.date).toLocaleString('en-US', {
          ...(new Date(g.date).toDateString() === new Date().toDateString() ? {} : { weekday: 'short' }),
          hour: 'numeric',
          minute: '2-digit',
        })
      : g.statusText || (g.state === 'post' ? 'Final' : '');
  return {
    key: `${player.league}:${player.id}:${g.eventId}`,
    name: player.name,
    short: player.shortName ?? short(player.name),
    team: mine?.abbreviation ?? player.team?.abbreviation ?? '',
    color: teamColor(player.team?.color),
    state: g.state,
    score:
      g.state === 'pre'
        ? `${mine?.homeAway === 'home' ? 'vs' : '@'} ${opp?.abbreviation ?? ''}`.trim()
        : `${mine?.abbreviation ?? ''} ${mine?.score ?? ''} · ${opp?.abbreviation ?? ''} ${opp?.score ?? ''}`.trim(),
    lead,
    status,
    line: g.state === 'pre' ? '' : g.didNotPlay ? 'Did not play' : compactLine(g.stats),
    big: g.state === 'pre' ? undefined : bigNumber(player.sport, g.stats, pts?.ppr),
    fantasy: pts ? pts.ppr.toFixed(1) : undefined,
    hurt: g.injury ? (g.injury.inGame ? 'Injured' : g.injury.status) : undefined,
    path: `/game/${player.sport}/${player.league}/${g.eventId}?player=${player.id}`,
  };
}

/** Live games first, then finals, then upcoming; within each, biggest number first. */
export function sortLiveRows(rows: LiveRow[]): LiveRow[] {
  const rank = { in: 0, post: 1, pre: 2 } as const;
  return [...rows].sort((a, b) => rank[a.state] - rank[b.state] || (firstNum(b.big?.value) ?? -1) - (firstNum(a.big?.value) ?? -1));
}
