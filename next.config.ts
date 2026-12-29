import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The test server builds apart from the normal one, so both can run at once.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Hostinger only runs the self-contained kind of build (see deploy/hostinger.sh).
  output: process.env.STANDALONE ? "standalone" : undefined,
  poweredByHeader: false,
  devIndicators: false,
  // Lets a phone on the same Wi-Fi use the development server. No effect in production.
  allowedDevOrigins: process.env.DEV_ORIGINS?.split(",").filter(Boolean),
  images: { unoptimized: true },
  serverExternalPackages: ["mysql2", "sharp"],
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
