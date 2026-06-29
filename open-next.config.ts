import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Default config: in-memory caches. ISR/on-demand revalidation works via the
// WORKER_SELF_REFERENCE binding, but the incremental cache is not persisted
// across deploys/instances. To make ISR durable later, add an R2 incremental
// cache: https://opennext.js.org/cloudflare/caching
export default defineCloudflareConfig();
