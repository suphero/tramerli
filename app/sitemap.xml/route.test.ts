import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

beforeEach(() => { process.env.API_INTERNAL_URL = "http://backend:8080"; });
afterEach(() => { delete process.env.API_INTERNAL_URL; vi.restoreAllMocks(); });

describe("sitemap.xml index", () => {
  it("lists a shard per real catalog year and never a year absent from the data", async () => {
    // Backend reports only 2026 + 2012 — 2005 is not in the system.
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify([2026, 2012]), { status: 200 })));
    const { GET } = await import("@/app/sitemap.xml/route");
    const body = await (await GET()).text();
    expect(body).toContain(`${"https://tramerli.com"}/sitemap-pages.xml`);
    expect(body).toContain("/hesapla/sitemap/2012.xml");
    expect(body).toContain("/hesapla/sitemap/2026.xml");
    expect(body).not.toContain("/hesapla/sitemap/2005.xml");
  });

  it("degrades to the page sitemap only when the backend is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("backend down")));
    const { GET } = await import("@/app/sitemap.xml/route");
    const body = await (await GET()).text();
    expect(body).toContain("/sitemap-pages.xml");
    expect(body).not.toContain("/hesapla/sitemap/");
  });
});
