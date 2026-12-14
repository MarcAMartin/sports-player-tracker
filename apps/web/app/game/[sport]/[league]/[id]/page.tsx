import type { Metadata } from "next";
import { Suspense } from "react";
import { leagueLabel } from "@player-radar/shared";
import { Spinner } from "@/components/States";
import { serverApi, soft } from "@/lib/server-api";
import { GameView } from "./game-view";

type Props = { params: Promise<{ sport: string; league: string; id: string }> };

const load = (sport: string, league: string, eventId: string) => soft(serverApi.boxScore({ sport, league, eventId }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { sport, league, id } = await params;
  const g = await load(sport, league, id);
  const [a, h] = g?.teams ?? [];
  if (!g || !a || !h) return {};
  const matchup = `${a.team.name} at ${h.team.name}`;
  return {
    title: `${a.team.abbreviation} @ ${h.team.abbreviation}`,
    description: `${matchup} (${leagueLabel(league)}): ${g.state === "pre" ? "preview, odds and team form" : "box score and player stats"} on StatLine.`,
  };
}

/** The box score comes in the page's HTML; the browser then keeps it fresh (every 20 seconds while live). */
export default async function GamePage({ params }: Props) {
  const { sport, league, id } = await params;
  const game = await load(sport, league, id);
  return (
    <Suspense fallback={<Spinner label="Loading box score" shape="game" />}>
      <GameView initial={game} />
    </Suspense>
  );
}
