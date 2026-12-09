import { Suspense } from "react";
import { Spinner } from "@/components/States";
import { GameView } from "./game-view";

export default function GamePage() {
  return (
    <Suspense fallback={<Spinner label="Loading box score" shape="game" />}>
      <GameView />
    </Suspense>
  );
}
