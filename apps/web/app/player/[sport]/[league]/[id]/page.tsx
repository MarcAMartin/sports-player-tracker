import { Suspense } from "react";
import { Spinner } from "@/components/States";
import { PlayerView } from "./player-view";

export default function PlayerPage() {
  return (
    <Suspense fallback={<Spinner label="Loading player" shape="player" />}>
      <PlayerView />
    </Suspense>
  );
}
