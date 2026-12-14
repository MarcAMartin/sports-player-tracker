import type { Metadata } from "next";
import { Suspense } from "react";
import { findLeague } from "@player-radar/shared";
import { Spinner } from "@/components/States";
import { serverApi, soft } from "@/lib/server-api";
import { LeagueView } from "./league-view";

type Props = { params: Promise<{ league: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = findLeague((await params).league);
  if (!l) return {};
  return {
    title: `${l.short} standings and schedule`,
    description: `${l.name} standings, division and conference races, playoff picture and schedule on StatLine.`,
  };
}

/** The standings come in the page's HTML; the browser then keeps them fresh. */
export default async function LeaguePage({ params }: Props) {
  const l = findLeague((await params).league);
  const standings = l ? await soft(serverApi.standings(l.key)) : undefined;
  return (
    <Suspense fallback={<Spinner label="Loading league" />}>
      <LeagueView initial={standings} />
    </Suspense>
  );
}
