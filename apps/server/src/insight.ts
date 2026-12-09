/**
 * StatLine Player Insight: a few plain sentences on where a player is headed.
 *
 * Signals (each +1 / -1 toward "Trending up" / "Cooling off"):
 * - Form: last 5 games vs the season average of the player's main stat (±12%).
 * - Fantasy: ESPN roster % change over the last 7 days (±1 point).
 * - StatLine Trending: on this week's top 25 for the league (+1; only read if already built).
 * - Injury: out / injured reserve (-1).
 * Context sentences: career stage and awards (pros), class, national ranks, AP poll and pro outlook
 * (college), the league rank of a top-10 stat, and the most relevant recent ESPN headline.
 */
import { primaryStatIndex, type GameLog, type PlayerDetail, type PlayerInsight } from '@player-radar/shared';
import { TtlCache } from './cache';
import { COMMON, SITE, cached, getGameLog, getPlayer } from './espn';
import { trendingRankIfBuilt } from './trending';

const MINUTE = 60_000;
const DAY = 86_400_000;
const insights = new TtlCache(1000);
const seg = encodeURIComponent;

export interface InsightNews {
  headline: string;
  type?: string;
  published?: string;
}

export interface InsightInput {
  player: PlayerDetail;
  log?: GameLog | null;
  news?: InsightNews[];
  /** ESPN fantasy: percent of leagues rostering the player, and its change over 7 days. */
  fantasy?: { percentOwned?: number; last7Days?: number };
  awards?: { name: string; count: number }[];
  trending?: { rank: number };
  /** College: the team's AP poll rank. */
  apRank?: number;
  now?: Date;
}

const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;

/** "Patrick Mahomes" → "Mahomes", "Michael Penix Jr." → "Penix". */
export function lastName(name: string): string {
  const parts = name.trim().split(/\s+/);
  while (parts.length > 1 && SUFFIX.test(parts[parts.length - 1])) parts.pop();
  return parts[parts.length - 1] ?? name;
}

const rankNumber = (rank?: string): number => Number(rank?.match(/(\d+)/)?.[1]) || Infinity;
const cleanRank = (rank: string) => rank.replace(/^Tied-/, 'tied-');
const num = (v: unknown): number | undefined => {
  const n = parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
};
const fmt = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toString() : n.toFixed(1));

/** Last 5 games vs the season average of the main stat, or undefined with too few games. */
export function recentForm(log: GameLog | null | undefined): { label: string; recent: number; season: number; ratio: number } | undefined {
  if (!log?.games.length || log.games.length < 6) return undefined;
  const i = primaryStatIndex(log);
  const vals = log.games.map((g) => num(g.values[i])).filter((v): v is number => v != null);
  if (vals.length < 6) return undefined;
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const recent = avg(vals.slice(0, 5));
  const season = avg(vals);
  if (season <= 0) return undefined;
  return { label: log.labels[i] ?? '', recent, season, ratio: recent / season };
}

/** Hype words worth surfacing even when the headline doesn't name the player (ESPN tags them on it). */
const HYPE = /\b(draft|mock|lottery|prospect|all-american|player of the year|mvp|rookie of the year|all-star|pro bowl|under 25|power rank|candidates)/i;
/** Worth surfacing when the headline names the player. */
const NAMED = /\b(record|career-high|career high|breakout|award|extension|contract|trade|injur|return|scores|drops|leads|historic)/i;

/** The most telling recent headline about the player (stories over clips, buzz words first). */
export function pickHeadline(news: InsightNews[] = [], last: string, now: Date): { headline?: string; weekCount: number } {
  const recent = news.filter((n) => n.headline && (!n.published || now.getTime() - Date.parse(n.published) < 21 * DAY));
  const named = recent.filter((n) => n.headline.includes(last));
  const weekCount = named.filter((n) => n.published && now.getTime() - Date.parse(n.published) < 7 * DAY).length;
  const pick =
    recent.find((n) => HYPE.test(n.headline)) ?? named.find((n) => NAMED.test(n.headline) && n.type !== 'Media') ?? named.find((n) => n.type !== 'Media') ?? named[0];
  return { headline: pick?.headline, weekCount };
}

const CLASS = /^(freshman|sophomore|junior|senior|graduate|redshirt)/i;

/** Pure: the insight from already-fetched signals (tested in insight.test.ts). */
export function buildInsight(input: InsightInput): PlayerInsight {
  const { player: p, now = new Date() } = input;
  const last = lastName(p.name);
  const college = p.league.includes('college');
  const team = p.team?.name;
  const sentences: string[] = [];
  let score = 0;

  // 1. Who they are: college class and pro outlook, or career stage and résumé.
  const ranked = p.highlights
    .filter((h) => h.rank && rankNumber(h.rank) < Infinity)
    .sort((a, b) => rankNumber(a.rank) - rankNumber(b.rank));
  const best = ranked[0];
  if (college) {
    const cls = CLASS.test(p.experience ?? '') ? p.experience!.toLowerCase() : undefined;
    const where = team ? `${team}${input.apRank ? `, No. ${input.apRank} in the AP poll` : ''}` : undefined;
    if (cls && where) sentences.push(`${last} is a ${cls} for the ${where}.`);
    else if (where) sentences.push(`${last} plays for the ${where}.`);
    const shown = ranked.slice(0, 2).map((h) => `${h.value} ${h.label} (${cleanRank(h.rank!)} nationally)`);
    if (shown.length) sentences.push(`This season: ${shown.join(' and ')}.`);
    const early = /freshman|sophomore/i.test(cls ?? '');
    const late = /senior|graduate/i.test(cls ?? '');
    const elite = best && rankNumber(best.rank) <= 25;
    if (elite && early) sentences.push('Elite production this early is the profile pro scouts circle well before draft night.');
    else if (elite) sentences.push(`Numbers like these keep ${last} in the pro draft conversation.`);
    else if (late) sentences.push('With college eligibility winding down, this season is the case for a pro future.');
    else if (early) sentences.push('Still early in college, with time to build a pro case.');
    else if (best && rankNumber(best.rank) <= 100) sentences.push(`Production that has ${last} on the pro radar.`);
  } else {
    const nth = Number(p.experience?.match(/^(\d+)/)?.[1]) || (/rookie/i.test(p.experience ?? '') ? 1 : 0);
    const withTeam = team ? ` with the ${team}` : '';
    if (nth === 1) sentences.push(`${last} is a rookie${withTeam}, at the very start of the career arc.`);
    else if (nth >= 2 && nth <= 3) sentences.push(`${last} is in year ${nth}${withTeam}, still early in the career arc.`);
    else if (nth >= 4 && nth <= 8) sentences.push(`${last} is in season ${nth}${withTeam}, squarely in prime years.`);
    else if (nth >= 9) sentences.push(`In year ${nth}${withTeam}, ${last} is an established veteran.`);
    const awards = (input.awards ?? []).sort((a, b) => b.count - a.count).slice(0, 2);
    if (awards.length) sentences.push(`Career honors include ${awards.map((a) => `${a.count}x ${a.name}`).join(' and ')}.`);
    if (best && rankNumber(best.rank) <= 10) sentences.push(`Ranks ${cleanRank(best.rank!)} in the league in ${best.displayName.toLowerCase()} this season.`);
  }

  // 2. Form: last 5 games vs the season.
  const form = recentForm(input.log);
  if (form) {
    const dir = form.ratio >= 1.12 ? 1 : form.ratio <= 0.88 ? -1 : 0;
    score += dir;
    const tail = dir > 0 ? ', a clear uptick' : dir < 0 ? ', a dip from the usual pace' : ', right on pace';
    sentences.push(`Over the last 5 games: ${fmt(form.recent)} ${form.label} a game vs ${fmt(form.season)} on the season${tail}.`);
  }

  // 3. Buzz: StatLine Trending, fantasy adds/drops, ESPN headlines.
  if (input.trending) {
    score += 1;
    sentences.push(`No. ${input.trending.rank} on StatLine's Trending list this week.`);
  }
  const own = input.fantasy?.percentOwned;
  const d7 = input.fantasy?.last7Days;
  if (own != null && d7 != null && Math.abs(d7) >= 1) {
    score += d7 > 0 ? 1 : -1;
    sentences.push(`Fantasy managers are ${d7 > 0 ? 'adding' : 'dropping'} ${last}: rostered in ${own.toFixed(1)}% of ESPN leagues, ${d7 > 0 ? 'up' : 'down'} ${Math.abs(d7).toFixed(1)} this week.`);
  }
  const { headline, weekCount } = pickHeadline(input.news, last, now);
  if (headline) sentences.push(weekCount >= 3 ? `A busy news week (${weekCount} ESPN stories), led by "${headline}".` : `In the news: "${headline}".`);

  // 4. Injury.
  if (p.injury) {
    const out = p.injury.severity === 'out';
    if (out) score -= 1;
    sentences.push(`${out ? 'Currently out' : `Listed ${p.injury.status.toLowerCase()}`}${p.injury.type ? ` (${p.injury.type.toLowerCase()})` : ''}${out ? ', which puts the next stretch on hold' : ''}.`);
  }

  const trend: PlayerInsight['trend'] = score >= 1 ? 'up' : score <= -1 ? 'down' : 'steady';
  sentences.push(
    trend === 'up'
      ? college
        ? 'A rising name to know before the pros.'
        : "Momentum like this tends to raise a player's profile."
      : trend === 'down'
        ? 'Worth watching whether the dip lasts.'
        : 'A steady profile for now.',
  );

  return {
    trend,
    label: trend === 'up' ? 'Trending up' : trend === 'down' ? 'Cooling off' : 'Holding steady',
    text: sentences.join(' '),
    updated: now.toISOString(),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** The team's place in the AP poll (college), from ESPN's rankings. */
async function apRank(sport: string, league: string, teamId?: string): Promise<number | undefined> {
  if (!teamId) return undefined;
  const raw = await cached(`${SITE}/${seg(sport)}/${seg(league)}/rankings`, 6 * 60 * MINUTE).catch(() => null);
  const poll = (raw?.rankings ?? []).find((r: Json) => /^AP/i.test(r.name ?? r.shortName ?? '')) ?? raw?.rankings?.[0];
  const hit = (poll?.ranks ?? []).find((r: Json) => String(r.team?.id) === teamId);
  return Number(hit?.current) || undefined;
}

/** StatLine Player Insight for one player, cached for 30 minutes. */
export function getInsight(sport: string, league: string, id: string): Promise<PlayerInsight> {
  return insights.get(`${sport}/${league}/${id}`, 30 * MINUTE, async () => {
    const overviewUrl = `${COMMON}/sports/${seg(sport)}/${seg(league)}/athletes/${seg(id)}/overview`;
    const [player, log, overview] = await Promise.all([
      getPlayer(sport, league, id),
      getGameLog(sport, league, id).catch(() => null),
      cached(overviewUrl, 5 * MINUTE).catch(() => null),
    ]);
    const f = overview?.fantasy;
    return buildInsight({
      player,
      log,
      news: (overview?.news ?? []).map((n: Json) => ({ headline: String(n.headline ?? ''), type: n.type, published: n.published })),
      fantasy: f ? { percentOwned: num(f.percentOwned), last7Days: num(f.last7Days) } : undefined,
      awards: (overview?.awards ?? []).map((a: Json) => ({ name: String(a.name), count: Number(String(a.displayCount ?? '1').replace(/x$/i, '')) || 1 })),
      trending: trendingRankIfBuilt(league, id),
      apRank: league.includes('college') ? await apRank(sport, league, player.team?.id) : undefined,
    });
  });
}
