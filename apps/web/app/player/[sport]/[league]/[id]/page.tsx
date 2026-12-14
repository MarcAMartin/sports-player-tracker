import type { Metadata } from "next";
import { Suspense } from "react";
import { leagueLabel } from "@player-radar/shared";
import { Spinner } from "@/components/States";
import { serverApi, soft } from "@/lib/server-api";
import { PlayerView } from "./player-view";

type Props = { params: Promise<{ sport: string; league: string; id: string }> };

const load = (ref: { sport: string; league: string; id: string }) => soft(serverApi.player(ref));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load(await params);
  if (!p) return {};
  const where = [p.position, p.team?.name, leagueLabel(p.league)].filter(Boolean).join(" · ");
  return {
    title: p.name,
    description: `${p.name} (${where}): season stats, game log, career numbers and next game on StatLine.`,
  };
}

/** The player's profile comes in the page's HTML; the browser then keeps it fresh. */
export default async function PlayerPage({ params }: Props) {
  const ref = await params;
  const [player, log] = await Promise.all([load(ref), soft(serverApi.gamelog(ref))]);
  return (
    <Suspense fallback={<Spinner label="Loading player" shape="player" />}>
      <PlayerView initial={player} initialLog={log} />
    </Suspense>
  );
}
