import { Suspense } from "react";
import { Spinner } from "@/components/States";
import { NewsView } from "./news-view";

export const metadata = { title: "News" };

export default function NewsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <NewsView />
    </Suspense>
  );
}
