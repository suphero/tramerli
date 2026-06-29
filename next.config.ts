import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  output: "standalone",
  // Pin the tracing/filesystem root to THIS project so the standalone build
  // emits .next/standalone/server.js directly (parent dirs contain other
  // lockfiles which would otherwise be inferred as the workspace root).
  outputFileTracingRoot: __dirname,
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;

// Makes Cloudflare bindings available during `next dev`. No-op for production.
initOpenNextCloudflareForDev();
