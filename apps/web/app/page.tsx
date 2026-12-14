import { HomeSwitch } from "./home-switch";
import { Landing } from "./landing";

export const metadata = {
  title: { absolute: "StatLine - Sports Player Tracker: live stats, scores and game logs" },
};

// Rendered per request (its data is still cached for a minute): Vercel's background re-render of a cached home page
// came out as the sign-in spinner instead of the landing page.
export const dynamic = "force-dynamic";

export default function HomePage() {
  return <HomeSwitch landing={<Landing />} />;
}
