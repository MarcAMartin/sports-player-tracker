import type { MetadataRoute } from "next";

/** Lets phones "Add to Home Screen" and open StatLine full-screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StatLine - Sports Player Tracker",
    short_name: "StatLine",
    description: "Track your favorite athletes: games, stats and game logs.",
    start_url: "/",
    display: "standalone",
    background_color: "#0A1222",
    theme_color: "#0A1222",
    orientation: "portrait",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
