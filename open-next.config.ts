import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Read-only incremental cache backed by Workers static assets: it serves the
// pages prerendered at build time (e.g. /rehber/*) straight from the asset
// bundle. The library default is the "dummy" cache, which THROWS on every read
// (the old "in-memory caches" comment here was wrong). That made Next re-render
// prerendered routes on every hit, and `dynamicParams = false` pages then threw
// `NoFallbackError` on the background revalidate path (the Cloudflare errors).
//
// This cache cannot store runtime output, so all data-driven routes (/hesapla/*)
// render dynamically — live from the backend — instead of ISR. When traffic
// grows, swap this for the durable R2 incremental cache (+ D1 tag cache + queue)
// to re-enable ISR/on-demand revalidation: https://opennext.js.org/cloudflare/caching
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
