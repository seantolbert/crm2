import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keeps the dev badge from covering the tab bar during visual comparison.
  devIndicators: false,
  // A package-lock.json in the home directory would otherwise be picked as the root.
  turbopack: { root: path.resolve(".") },
  // CSV import sends up to 2,000 reviewed rows to one server action (~0.5–1 MB).
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
};

export default nextConfig;
