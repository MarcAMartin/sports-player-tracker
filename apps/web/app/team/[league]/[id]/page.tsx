import { Suspense } from "react";
import { Spinner } from "@/components/States";
import { TeamView } from "./team-view";

export default function TeamPage() {
  return (
    <Suspense fallback={<Spinner label="Loading team" shape="player" />}>
      <TeamView />
    </Suspense>
  );
}
