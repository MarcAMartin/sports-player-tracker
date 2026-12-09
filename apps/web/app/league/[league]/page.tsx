import { Suspense } from "react";
import { Spinner } from "@/components/States";
import { LeagueView } from "./league-view";

export default function LeaguePage() {
  return (
    <Suspense fallback={<Spinner label="Loading league" />}>
      <LeagueView />
    </Suspense>
  );
}
