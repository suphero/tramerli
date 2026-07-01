import "server-only";

// Server-only. Thin wrapper over the Cloudflare Workers Cache API
// (`caches.default`) for hot, full-latest-period-scan D1 reads (landing
// years/brands, finder presets, year/brand summaries). NOT available in
// `next dev`, tests, or non-Worker runtimes, so every path gracefully falls
// back to just running the query — applying `cached()` can never break a
// page, worst case is "no cache hit". Best-effort by design: any cache
// error (match/put) is swallowed and we fall through to running/returning
// the live value.

type CacheLike = {
  match(req: Request): Promise<Response | undefined>;
  put(req: Request, res: Response): Promise<void>;
};

function getCache(): CacheLike | null {
  const c = (globalThis as unknown as { caches?: { default?: CacheLike } }).caches;
  return c?.default ?? null;
}

/** Cache a query result in the Cloudflare Cache API for ttlSeconds. Falls back to
 *  running fn() directly if the cache is unavailable or errors. Best-effort. */
export async function cached<T>(key: string, ttlSeconds: number, fn: () => Promise<T>): Promise<T> {
  const cache = getCache();
  if (!cache) return fn();
  const req = new Request(`https://tramerli-cache.internal/${encodeURIComponent(key)}`);
  try {
    const hit = await cache.match(req);
    if (hit) return (await hit.json()) as T;
  } catch {
    /* fall through and recompute */
  }
  const value = await fn();
  try {
    await cache.put(
      req,
      new Response(JSON.stringify(value), {
        headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${ttlSeconds}` },
      })
    );
  } catch {
    /* best-effort caching */
  }
  return value;
}
