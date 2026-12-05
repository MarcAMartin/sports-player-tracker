import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The shared workspace package ships TypeScript source.
  transpilePackages: ["@player-radar/shared"],
};

export default nextConfig;
