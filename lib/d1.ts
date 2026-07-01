import "server-only";
// Server-only. Resolves the D1 binding from the OpenNext Cloudflare context.
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database } from "@cloudflare/workers-types";

export function getDb(): D1Database {
  const { env } = getCloudflareContext();
  const dbBinding = (env as { DB?: D1Database }).DB;
  if (!dbBinding) throw new Error("D1 binding DB is not available in this context");
  return dbBinding;
}
