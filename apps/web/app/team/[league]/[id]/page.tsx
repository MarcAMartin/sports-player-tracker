import type { Metadata } from "next";
import { Suspense } from "react";
import { leagueLabel } from "@player-radar/shared";
import { Spinner } from "@/components/States";
import { serverApi, soft } from "@/lib/server-api";
import { TeamView } from "./team-view";

type Props = { params: Promise<{ league: string; id: string }> };

const load = (league: string, id: string) => soft(serverApi.teamSchedule(league, id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { league, id } = await params;
  const d = await load(league, id);
  if (!d) return {};
  const extra = [d.record, d.standing].filter(Boolean).join(", ");
  return {
    title: d.team.name,
    description: `${d.team.name} ${leagueLabel(league)} schedule, results, roster and trending players${extra ? ` (${extra})` : ""} on StatLine.`,
  };
}

/** The team's schedule comes in the page's HTML; the browser then keeps it fresh. */
export default async function TeamPage({ params }: Props) {
  const { league, id } = await params;
  const sched = await load(league, id);
  return (
    <Suspense fallback={<Spinner label="Loading team" shape="player" />}>
      <TeamView initial={sched} />
    </Suspense>
  );
}
