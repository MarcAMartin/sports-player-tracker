import { HomeSwitch } from "./home-switch";
import { Landing } from "./landing";

export const metadata = {
  title: { absolute: "StatLine - Sports Player Tracker: live stats, scores and game logs" },
};

export default function HomePage() {
  return <HomeSwitch landing={<Landing />} />;
}
