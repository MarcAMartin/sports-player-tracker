/**
 * Box-score impact: the production measure behind Trending (server: apps/server/src/trending.ts), and the
 * same measure for a single game, so the game page can rank each squad (`gameTrending`).
 */
import { fantasyPoints } from './fantasy';
import type { BoxScore, PlayerSummary, TeamRef, TodayStatLine, TrendingStat } from './types';

// ---------------------------------------------------------------- per-game impact

/** One player's lines in one game, keyed "category|label" (category is '' for single-table sports). */
export type Line = Map<string, string>;

export const n = (v: string | undefined): number => {
  const x = parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(x) ? x : 0;
};
/** "14-24" / "19/29" → [14, 24] */
export const pair = (v: string | undefined): [number, number] => {
  const m = String(v ?? '').match(/^(\d+)\s*[-/]\s*(\d+)$/);
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
};
/** Baseball innings "6.1" = 6⅓. */
export const innings = (v: string | undefined): number => {
  const x = n(v);
  const whole = Math.trunc(x);
  return whole + (Math.round((x - whole) * 10) / 3);
};
export const get = (line: Line, cat: string, label: string) => line.get(`${cat}|${label}`);

/**
 * Box-score impact of one game, by sport. Basketball is Hollinger's game score; football is PPR fantasy
 * points plus IDP-style defense; hockey, baseball and soccer use common daily-fantasy weights.
 */
export function impact(sport: string, line: Line, won?: boolean): number {
  switch (sport) {
    case 'basketball': {
      const [fgm, fga] = pair(get(line, '', 'FG'));
      const [ftm, fta] = pair(get(line, '', 'FT'));
      const g = (l: string) => n(get(line, '', l));
      return (
        g('PTS') + 0.4 * fgm - 0.7 * fga - 0.4 * (fta - ftm) + 0.7 * g('OREB') + 0.3 * g('DREB') + g('STL') + 0.7 * g('AST') + 0.7 * g('BLK') - 0.4 * g('PF') - g('TO')
      );
    }
    case 'football': {
      const lines: TodayStatLine[] = [];
      const byCat = new Map<string, { labels: string[]; values: string[] }>();
      for (const [k, v] of line) {
        const [cat, label] = k.split('|');
        const row = byCat.get(cat) ?? { labels: [], values: [] };
        row.labels.push(label);
        row.values.push(v);
        byCat.set(cat, row);
      }
      for (const [category, row] of byCat) lines.push({ category, ...row });
      const fantasy = fantasyPoints(lines)?.ppr ?? 0;
      const d = (l: string) => n(get(line, 'Defensive', l));
      const defense = d('TOT') + 4 * d('SACKS') + 1.5 * d('PD') + 6 * d('TD') + 5 * n(get(line, 'Interceptions', 'INT')) + 6 * n(get(line, 'Interceptions', 'TD'));
      return fantasy + defense;
    }
    case 'hockey': {
      for (const cat of ['Goalies', '']) {
        if (line.has(`${cat}|SV`) && line.has(`${cat}|GA`)) {
          const ga = n(get(line, cat, 'GA'));
          const toi = get(line, cat, 'TOI') ?? '';
          const full = n(toi.split(':')[0]) >= 55;
          return 0.7 * n(get(line, cat, 'SV')) - 3.5 * ga + (won ? 6 : 0) + (ga === 0 && full ? 4 : 0);
        }
      }
      let best = 0;
      for (const cat of ['Forwards', 'Defenses', 'Skaters', '']) {
        if (!line.has(`${cat}|G`)) continue;
        const g = (l: string) => n(get(line, cat, l));
        // ESPN's S is shots on goal; its SOG column is shootout goals.
        best = Math.max(best, 8.5 * g('G') + 5 * g('A') + 1.5 * g('S') + 1.3 * g('BS'));
      }
      return best;
    }
    case 'baseball': {
      const b = (l: string) => n(get(line, 'Batting', l));
      const batting = 3 * b('H') + 7 * b('HR') + 2 * b('R') + 2 * b('RBI') + 2 * b('BB');
      const p = (l: string) => n(get(line, 'Pitching', l));
      const pitching = line.has('Pitching|IP')
        ? 2.25 * innings(get(line, 'Pitching', 'IP')) + 2 * p('K') - 2 * p('ER') - 0.6 * p('H') - 0.6 * p('BB')
        : 0;
      return batting + pitching;
    }
    case 'soccer': {
      const g = (l: string) => n(get(line, '', l));
      return 10 * g('G') + 6 * g('A') + 2 * g('SV');
    }
    default:
      return 0;
  }
}

// ---------------------------------------------------------------- week totals → key stats

export interface Week {
  player: PlayerSummary;
  games: number;
  production: number;
  /** Summed numbers per "category|label"; made-attempt pairs as "…|FG:m" and "…|FG:a". */
  totals: Map<string, number>;
  /** Latest game date seen, to keep the newest team. */
  last: string;
  wins: number;
  losses: number;
}

export function addTotals(week: Week, line: Line) {
  for (const [k, v] of line) {
    if (/^\d+\s*[-/]\s*\d+$/.test(v)) {
      const [m, a] = pair(v);
      week.totals.set(`${k}:m`, (week.totals.get(`${k}:m`) ?? 0) + m);
      week.totals.set(`${k}:a`, (week.totals.get(`${k}:a`) ?? 0) + a);
    } else if (k.endsWith('|IP')) {
      week.totals.set(k, (week.totals.get(k) ?? 0) + innings(v));
    } else {
      week.totals.set(k, (week.totals.get(k) ?? 0) + n(v));
    }
  }
}

const fix = (x: number, d = 1) => x.toFixed(d);
const avg = (x: number) => x.toFixed(3).replace(/^0/, '');

/** The week's key stats for a row, by sport (per-game averages in basketball, totals elsewhere). */
export function keyStats(sport: string, w: Pick<Week, 'games' | 'totals' | 'wins' | 'losses' | 'production'>, oneGame = false): TrendingStat[] {
  const t = (k: string) => w.totals.get(k) ?? 0;
  const has = (k: string) => w.totals.has(k);
  const out: TrendingStat[] = [];
  const add = (label: string, value: string) => out.push({ label, value });
  switch (sport) {
    case 'basketball': {
      const pg = (k: string) => (oneGame ? String(t(`|${k}`)) : fix(t(`|${k}`) / Math.max(1, w.games)));
      add(oneGame ? 'PTS' : 'PPG', pg('PTS'));
      add(oneGame ? 'REB' : 'RPG', pg('REB'));
      add(oneGame ? 'AST' : 'APG', pg('AST'));
      const att = t('|FG:a');
      if (att) add('FG%', fix((100 * t('|FG:m')) / att));
      break;
    }
    case 'football': {
      const passYds = t('Passing|YDS');
      const rushYds = t('Rushing|YDS');
      const recYds = t('Receiving|YDS');
      const tds = t('Passing|TD') + t('Rushing|TD') + t('Receiving|TD') + t('Kick Returns|TD') + t('Punt Returns|TD');
      if (passYds) add('PASS YDS', String(passYds));
      if (rushYds >= 20 || (rushYds && !passYds)) add('RUSH YDS', String(rushYds));
      if (t('Receiving|REC')) {
        add('REC', String(t('Receiving|REC')));
        if (!passYds) add('REC YDS', String(recYds));
      }
      if (tds) add('TD', String(tds));
      if (t('Passing|INT')) add('INT', String(t('Passing|INT')));
      if (!out.length) {
        if (has('Defensive|TOT')) add('TKL', String(t('Defensive|TOT')));
        if (t('Defensive|SACKS')) add('SACKS', String(t('Defensive|SACKS')));
        if (t('Interceptions|INT')) add('INT', String(t('Interceptions|INT')));
        if (t('Defensive|PD')) add('PD', String(t('Defensive|PD')));
        if (t('Kicking|PTS')) add('PTS', String(t('Kicking|PTS')));
      } else {
        out.splice(3);
        add('FPTS', fix(w.production));
      }
      break;
    }
    case 'hockey': {
      const goalie = ['Goalies', ''].find((c) => has(`${c}|SV`) && has(`${c}|GA`));
      if (goalie !== undefined) {
        const sv = t(`${goalie}|SV`);
        const sa = t(`${goalie}|SA`) || sv + t(`${goalie}|GA`);
        add('W-L', `${w.wins}-${w.losses}`);
        if (sa) add('SV%', avg(sv / sa));
        add('SV', String(sv));
        add('GA', String(t(`${goalie}|GA`)));
      } else {
        const sum = (l: string) => ['Forwards', 'Defenses', 'Skaters', ''].reduce((s, c) => s + t(`${c}|${l}`), 0);
        add('G', String(sum('G')));
        add('A', String(sum('A')));
        add('PTS', String(sum('G') + sum('A')));
        add('SOG', String(sum('S')));
      }
      break;
    }
    case 'baseball': {
      if (t('Pitching|IP')) {
        const ip = t('Pitching|IP');
        const whole = Math.trunc(ip + 1e-9);
        add('IP', `${whole}.${Math.round((ip - whole) * 3)}`);
        add('K', String(t('Pitching|K')));
        add('ERA', fix((9 * t('Pitching|ER')) / ip, 2));
      }
      if (t('Batting|AB')) {
        add('AVG', avg(t('Batting|H') / t('Batting|AB')));
        add('HR', String(t('Batting|HR')));
        add('RBI', String(t('Batting|RBI')));
      }
      break;
    }
    case 'soccer': {
      if (t('|SV') || (has('|GA') && !t('|G') && !t('|A'))) {
        add('SV', String(t('|SV')));
        add('GA', String(t('|GA')));
      } else {
        add('G', String(t('|G')));
        add('A', String(t('|A')));
      }
      break;
    }
  }
  return out.slice(0, 4);
}


// ---------------------------------------------------------------- one game, both squads ranked

/** A player's place on their team in one game, best first. */
export interface GameTrendRow {
  athlete: BoxScore['teams'][number]['categories'][number]['athletes'][number];
  /** Box-score impact in this game (see `impact`). */
  impact: number;
  /** 0-100 against the best player in the game. */
  score: number;
  stats: TrendingStat[];
}

/** Each team's players who've played, ranked by this game's box-score impact (same measure as Trending's production). */
export function gameTrending(g: BoxScore): { team: TeamRef; rows: GameTrendRow[] }[] {
  const teams = g.teams.map((side) => {
    const lines = new Map<string, { athlete: GameTrendRow['athlete']; line: Line; played: boolean }>();
    for (const cat of side.categories) {
      for (const a of cat.athletes) {
        if (!a.id || a.id === 'undefined') continue;
        const row = lines.get(a.id) ?? { athlete: a, line: new Map(), played: false };
        if (!a.didNotPlay && a.stats.some((v) => v !== '' && v !== '--')) row.played = true;
        cat.labels.forEach((label, i) => {
          if (a.stats[i] !== undefined && a.stats[i] !== '' && a.stats[i] !== '--') row.line.set(`${cat.name ?? ''}|${label}`, a.stats[i]);
        });
        lines.set(a.id, row);
      }
    }
    const rows = [...lines.values()]
      .filter(({ line, played }) => played && !(g.sport === 'basketball' && n(get(line, '', 'MIN')) <= 0 && !n(get(line, '', 'PTS'))))
      .map(({ athlete, line }) => {
        const week: Week = { player: {} as PlayerSummary, games: 1, production: 0, totals: new Map(), last: '', wins: side.winner ? 1 : 0, losses: side.winner === false ? 1 : 0 };
        week.production = impact(g.sport, line, side.winner);
        addTotals(week, line);
        return { athlete, impact: week.production, score: 0, stats: keyStats(g.sport, week, true) };
      });
    return { team: side.team, rows };
  });
  const best = Math.max(0, ...teams.flatMap((t) => t.rows.map((r) => r.impact)));
  for (const t of teams) {
    for (const r of t.rows) r.score = best > 0 ? Math.max(0, Math.round((100 * r.impact) / best)) : 0;
    t.rows.sort((a, b) => b.impact - a.impact || a.athlete.name.localeCompare(b.athlete.name));
  }
  return teams;
}
