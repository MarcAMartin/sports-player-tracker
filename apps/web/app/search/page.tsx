import { Suspense } from "react";
import { Spinner } from "@/components/States";
import { SearchView } from "./search-view";

export const metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <SearchView />
    </Suspense>
  );
}
