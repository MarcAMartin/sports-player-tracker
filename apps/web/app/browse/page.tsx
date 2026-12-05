import { Suspense } from "react";
import { Spinner } from "@/components/States";
import { BrowseView } from "./browse-view";

export const metadata = { title: "Browse" };

export default function BrowsePage() {
  return (
    <Suspense fallback={<Spinner />}>
      <BrowseView />
    </Suspense>
  );
}
