import { bettingLine, type GameCompetitor, type GameOdds } from "@player-radar/shared";

/** Game total, over/under, spread and moneyline chips (sportsbook lines via ESPN). */
export function BetLine({
  game,
  showProvider = false,
}: {
  game: { state: "pre" | "in" | "post"; competitors: GameCompetitor[]; odds?: GameOdds };
  showProvider?: boolean;
}) {
  const chips = bettingLine(game);
  if (!chips.length) return null;
  return (
    <div className="bet-line" aria-label="Betting lines">
      {chips.map((c) => (
        <span key={c.label} className={`bet-chip ${c.tone ?? ""}`}>
          <span className="bet-label">{c.label}</span> {c.value}
        </span>
      ))}
      {showProvider && game.odds?.provider && <span className="muted small bet-provider">Lines: {game.odds.provider}</span>}
    </div>
  );
}
