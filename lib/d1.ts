import "server-only";
// Server-only. Resolves the D1 binding from the OpenNext Cloudflare context.
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database } from "@cloudflare/workers-types";

// NOTE: lib/db.ts memoizes hot queries per request with React cache(), keyed
// partly on the binding object returned here — keep this returning `env.DB` itself
// (no per-call wrappers), or memoization breaks. In the Worker that is the tracking
// wrapper from worker/track-db.ts: one object per request, stable within it.
export function getDb(): D1Database {
  const { env } = getCloudflareContext();
  const dbBinding = (env as { DB?: D1Database }).DB;
  if (!dbBinding) throw new Error("D1 binding DB is not available in this context");
  return dbBinding;
}
