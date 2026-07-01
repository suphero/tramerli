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
  // Baseline hardening for every route. Deliberately NOT here: CSP (GA's
  // inline bootstrap needs nonce work — do it as its own change) and HSTS
  // (manage at the Cloudflare edge; includeSubDomains from app code could
  // lock out unrelated subdomains).
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;

// Makes Cloudflare bindings available during `next dev` by spawning Cloudflare's
// `workerd`. No-op for production. workerd is glibc-only, so it can't run on the
// Alpine (musl) dev container — and this app reads no CF bindings locally — so the
// compose dev service sets SKIP_CLOUDFLARE_DEV=1 to skip it there. Host `next dev`
// and the Cloudflare build/deploy path still initialize normally.
if (!process.env.SKIP_CLOUDFLARE_DEV) {
  initOpenNextCloudflareForDev();
}
