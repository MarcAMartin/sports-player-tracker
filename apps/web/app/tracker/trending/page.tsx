import { Suspense } from "react";
import { TrendingView } from "./trending-view";

export const metadata = { title: "Trending players" };

export default function TrendingPage() {
  return (
    <Suspense>
      <TrendingView />
    </Suspense>
  );
}
