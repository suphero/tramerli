// @vitest-environment node
import { describe, it, expect, afterEach, vi } from "vitest";
import { cached } from "./cache";

// Fake Cloudflare Cache API (`caches.default`): a Map-backed implementation
// of match()/put() good enough to exercise cached()'s hit/miss/fallback
// paths without a real Worker runtime.
function makeFakeCache() {
  const store = new Map<string, Response>();
  return {
    store,
    default: {
      async match(req: Request) {
        const hit = store.get(req.url);
        return hit ? hit.clone() : undefined;
      },
      async put(req: Request, res: Response) {
        store.set(req.url, res.clone());
      },
    },
  };
}

const originalCaches = (globalThis as unknown as { caches?: unknown }).caches;

afterEach(() => {
  if (originalCaches === undefined) {
    delete (globalThis as unknown as { caches?: unknown }).caches;
  } else {
    (globalThis as unknown as { caches?: unknown }).caches = originalCaches;
  }
  vi.restoreAllMocks();
});

describe("cached", () => {
  it("runs fn and returns its value when globalThis.caches is unavailable", async () => {
    delete (globalThis as unknown as { caches?: unknown }).caches;
    const fn = vi.fn(async () => ({ value: 42 }));
    const result = await cached("some-key", 21600, fn);
    expect(result).toEqual({ value: 42 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("on a cache miss, runs fn once and stores the value", async () => {
    const fake = makeFakeCache();
    (globalThis as unknown as { caches?: unknown }).caches = fake;
    const fn = vi.fn(async () => ({ value: "fresh" }));

    const result = await cached("miss-key", 21600, fn);

    expect(result).toEqual({ value: "fresh" });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fake.store.size).toBe(1);
  });

  it("on a cache hit, returns the cached value without calling fn again", async () => {
    const fake = makeFakeCache();
    (globalThis as unknown as { caches?: unknown }).caches = fake;
    const fn = vi.fn(async () => ({ value: "first" }));

    const first = await cached("hit-key", 21600, fn);
    expect(first).toEqual({ value: "first" });
    expect(fn).toHaveBeenCalledTimes(1);

    const second = await cached("hit-key", 21600, fn);
    expect(second).toEqual({ value: "first" });
    expect(fn).toHaveBeenCalledTimes(1); // still 1 — served from cache, fn not called again
  });
});
