import { LEAGUES, orderLeagues } from './leagues';

/** The ranking behind the Trending list, for its "How we rank" note (server: apps/server/src/trending.ts). */
export const TRENDING_FORMULA = "85% box-score production over the last 7 days, scored 0-100 against the league's best week, plus 15% ESPN news buzz.";

/** The per-sport detail under the formula. */
export const TRENDING_FORMULA_DETAIL =
  "Production is game score in basketball, PPR fantasy points plus tackles, sacks and picks in football, and fantasy-style points in hockey, baseball and soccer. Buzz is stories on ESPN that tag the player (3+ = full marks). Double-A has no ESPN news, so it ranks on production alone. In All leagues, college, WNBA, Double-A and soccer count a little less.";

/** League chips on the Trending view: NBA, NFL, college football, NCAAM first, then the rest in their usual order. */
const TRENDING_FIRST = ['nba', 'nfl', 'college-football', 'mens-college-basketball'];
export const TRENDING_LEAGUES = [
  ...TRENDING_FIRST.map((k) => LEAGUES.find((l) => l.key === k)!),
  ...LEAGUES.filter((l) => !TRENDING_FIRST.includes(l.key)),
];

/** Trending's league chips in the order the user saved in the Games league settings, or the Trending default. */
export function trendingLeagues(order: readonly string[] = []) {
  return order.length ? orderLeagues(order) : TRENDING_LEAGUES;
}
