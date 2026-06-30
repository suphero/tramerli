import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

beforeEach(() => { process.env.API_INTERNAL_URL = "http://backend:8080"; });
afterEach(() => { delete process.env.API_INTERNAL_URL; vi.restoreAllMocks(); });

describe("hesapla sitemap shards", () => {
  it("generateSitemaps emits one shard id per real catalog year (sorted, no phantom years)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify([2026, 2012]), { status: 200 })));
    const { generateSitemaps } = await import("@/app/hesapla/sitemap");
    expect(await generateSitemaps()).toEqual([{ id: 2012 }, { id: 2026 }]);
  });

  it("generateSitemaps emits no shards when the backend is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("backend down")));
    const { generateSitemaps } = await import("@/app/hesapla/sitemap");
    expect(await generateSitemaps()).toEqual([]);
  });
});
