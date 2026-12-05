import type { BoxScore, BoxScoreAthlete, TeamRef, TodayStatLine } from './types';

export interface FantasyPoints {
  /** Standard scoring: no points for catches. */
  standard: number;
  /** Half point per reception. */
  half: number;
  /** Point per reception: standard + 1 per catch. */
  ppr: number;
}

/**
 * Fantasy football points from one game's box-score lines (ESPN categories: Passing, Rushing,
 * Receiving, Fumbles, Kick/Punt Returns, Kicking). Common league defaults:
 * 1 pt / 25 passing yds, 4 per passing TD, -2 per INT, 1 pt / 10 rushing or receiving yds,
 * 6 per rushing/receiving/return TD, -2 per fumble lost, kickers get their points scored.
 * Two-point conversions aren't in the box score, so they're not counted.
 * Returns undefined when there's nothing fantasy-relevant (e.g. a lineman or a defender).
 */
export function fantasyPoints(lines: TodayStatLine[]): FantasyPoints | undefined {
  let base = 0;
  let catches = 0;
  let counted = false;
  for (const line of lines) {
    const cat = (line.category ?? '').toLowerCase();
    const get = (label: string) => {
      const i = line.labels.indexOf(label);
      if (i < 0) return 0;
      const n = parseFloat(String(line.values[i]).replace(/,/g, ''));
      return Number.isFinite(n) ? n : 0;
    };
    if (cat === 'passing') {
      base += get('YDS') / 25 + get('TD') * 4 - get('INT') * 2;
      counted = true;
    } else if (cat === 'rushing') {
      base += get('YDS') / 10 + get('TD') * 6;
      counted = true;
    } else if (cat === 'receiving') {
      base += get('YDS') / 10 + get('TD') * 6;
      catches += get('REC');
      counted = true;
    } else if (cat === 'fumbles') {
      base -= get('LOST') * 2;
    } else if (cat === 'kick returns' || cat === 'punt returns') {
      base += get('TD') * 6;
    } else if (cat === 'kicking') {
      base += get('PTS');
      counted = true;
    }
  }
  if (!counted) return undefined;
  const round = (n: number) => Math.round(n * 10) / 10;
  return { standard: round(base), half: round(base + catches / 2), ppr: round(base + catches) };
}

export interface FantasyRow {
  athlete: BoxScoreAthlete;
  team: TeamRef;
  points: FantasyPoints;
}

/** Every player's fantasy points in a football box score, highest PPR first. */
export function fantasyBoard(g: BoxScore): FantasyRow[] {
  if (g.sport !== 'football') return [];
  const byPlayer = new Map<string, { athlete: BoxScoreAthlete; team: TeamRef; lines: TodayStatLine[] }>();
  for (const t of g.teams) {
    for (const cat of t.categories) {
      for (const a of cat.athletes) {
        const row = byPlayer.get(a.id) ?? { athlete: a, team: t.team, lines: [] };
        row.lines.push({ category: cat.name, labels: cat.labels, values: a.stats });
        byPlayer.set(a.id, row);
      }
    }
  }
  const rows: FantasyRow[] = [];
  for (const { athlete, team, lines } of byPlayer.values()) {
    const points = fantasyPoints(lines);
    if (points && (points.ppr !== 0 || points.standard !== 0)) rows.push({ athlete, team, points });
  }
  return rows.sort((a, b) => b.points.ppr - a.points.ppr);
}
