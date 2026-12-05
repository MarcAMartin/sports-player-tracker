import type { NextConfig } from "next";

/**
 * The browser always calls this site's own /api/*, and Next forwards it to the Player Radar
 * server. That way phones on your Wi-Fi (or anywhere, once deployed) never need to know the
 * Mac mini's address, and there are no CORS or mixed-content problems.
 *
 * API_URL is where the server lives: http://localhost:4000 when the website runs on the Mac mini,
 * or your HTTPS tunnel URL on Vercel.
 */
const API_URL = (process.env.API_URL || "http://localhost:4000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // The shared workspace package ships TypeScript source.
  transpilePackages: ["@player-radar/shared"],
  // Let phones/tablets on your home network use the dev server (npm run dev) at http://<mac-ip>:3000
  // or http://<mac-name>.local:3000. Without this, Next blocks its dev scripts and the page never loads data.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
