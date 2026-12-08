/** The ranking behind the Trending list, for its "How we rank" note (server: apps/server/src/trending.ts). */
export const TRENDING_FORMULA = "85% box-score production over the last 7 days, scored 0-100 against the league's best week, plus 15% ESPN news buzz.";

/** The per-sport detail under the formula. */
export const TRENDING_FORMULA_DETAIL =
  "Production is game score in basketball, PPR fantasy points plus tackles, sacks and picks in football, and fantasy-style points in hockey, baseball and soccer. Buzz is stories on ESPN that tag the player (3+ = full marks). In All leagues, college, WNBA and soccer count a little less.";
