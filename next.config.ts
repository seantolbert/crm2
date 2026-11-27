import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keeps the dev badge from covering the tab bar during visual comparison.
  devIndicators: false,
  // A package-lock.json in the home directory would otherwise be picked as the root.
  turbopack: { root: path.resolve(".") },
};

export default nextConfig;
