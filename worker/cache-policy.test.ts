// @vitest-environment node
import { describe, expect, it } from "vitest";
import { edgeSeconds, withCachePolicy } from "./cache-policy";

const u = (p: string) => new URL(p, "https://tramerli.com");

describe("edgeSeconds", () => {
  it.each([
    ["GET",  "/hesapla/2020/bmw/520i", 200, "blood", 2592000],
    ["GET",  "/hesapla/2020/bmw/520i", 200, "next", 10800],
    ["HEAD", "/", 200, "next", 10800],
    ["GET",  "/hesapla/2020/bmw/520i?t=2023-05-01:1000", 200, "blood", 2592000],
    ["GET",  "/hesapla/2020/bmw/520i?paylas=1", 200, "blood", 2592000],
    ["GET",  "/hesapla/2020/bmw/520i?utm_source=x", 200, "blood", 0],
    ["GET",  "/hesapla/2020/bmw?sayfa=2", 200, "next", 10800],
    ["GET",  "/hesapla/2020?_rsc=abc", 200, "next", 0],
    ["GET",  "/hesapla/2020/bmw/yok", 307, "blood", 0],
    ["GET",  "/rehber/yok", 404, "next", 60],
    ["GET",  "/", 500, "next", 0],
    ["POST", "/api/calculate", 200, "blood", 0],
    ["GET",  "/api/og?year=2020", 200, "next", 0],
    ["GET",  "/api/search?sort=price_desc", 200, "next", 0],
    ["GET",  "/api/years", 200, "next", 10800],
    ["GET",  "/bilinmeyen", 200, "next", 0],
    // listede olmayan sorgu anahtarı 404'te de saklanmaz
    ["GET",  "/rehber/yok?utm_source=x", 404, "next", 0],
    ["GET",  "/hesapla/2020", 308, "next", 0],
    ["GET",  "/hesapla/2020/bmw/520i/x", 200, "next", 0],
    ["GET",  "/hesapla/2020/bmw/520i/x", 404, "next", 0],
    // 404 yalnızca GET/HEAD ve listedeki yol için
    ["HEAD", "/rehber/yok", 404, "next", 60],
    ["POST", "/rehber/yok", 404, "next", 0],
    ["GET",  "/bilinmeyen", 404, "next", 0],
    // 304, doğruladığı 200 ile aynı süreyi alır
    ["GET",  "/hesapla/2020/bmw/520i", 304, "blood", 2592000],
    ["GET",  "/rehber", 304, "next", 10800],
    ["HEAD", "/rehber", 304, "next", 10800],
    ["GET",  "/rehber?utm_source=x", 304, "next", 0],
    ["GET",  "/bilinmeyen", 304, "next", 0],
    ["POST", "/rehber", 304, "next", 0],
    // tekrarlanan izinli anahtar
    ["GET",  "/hesapla/2020/bmw/520i?t=a&t=b", 200, "blood", 2592000],
    ["GET",  "/bul/ucuz?n=2&m=3", 200, "next", 10800],
    // yıl tam dört hane
    ["GET",  "/hesapla/20201", 200, "next", 0],
    ["GET",  "/hesapla/abcd", 200, "next", 0],
  ] as const)("%s %s %i %s -> %i", (m, p, s, src, want) =>
    expect(edgeSeconds(m, u(p), s, src)).toBe(want),
  );

  it.each([
    "/",
    "/hesapla",
    "/hesapla/2020",
    "/bul",
    "/bul/ucuz",
    "/rehber",
    "/rehber/kasko",
    "/istatistikler/ortalama-arac-yasi",
    "/istatistikler/ikinci-el-devir/ankara",
    "/api/years",
    "/api/years/2020/brands",
    "/api/years/2020/brands/bmw/models",
    "/api/fx",
    "/api/catalog/2020/bmw/520i/prices",
    "/sitemap.xml",
    "/sitemap-pages.xml",
    "/hesapla/sitemap/2020.xml",
    "/robots.txt",
  ])("%s saklanır", (p) => expect(edgeSeconds("GET", u(p), 200, "next")).toBe(10800));

  it.each(["/istatistikler", "/hesapla/", "/api/revalidate"])("%s saklanmaz", (p) =>
    expect(edgeSeconds("GET", u(p), 200, "next")).toBe(0),
  );
});

describe("withCachePolicy", () => {
  it("saklanan yanıt: kenarda süreli, tarayıcıda doğrulamalı, Vary korunur", () => {
    const r = withCachePolicy(new Response("x", { headers: { "Cache-Control": "private, no-store", Vary: "rsc" } }), 10800);
    expect(r.headers.get("Cloudflare-CDN-Cache-Control")).toBe("max-age=10800, stale-if-error=0");
    expect(r.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
    expect(r.headers.get("Vary")).toBe("rsc");
  });

  it("başlıksız yanıtı sezgisel cache'e bırakmaz", () => {
    const r = withCachePolicy(new Response("[]"), 0);
    expect(r.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });

  it("saklanmayan yanıtın tarayıcı başlığına dokunmaz (og)", () => {
    const r = withCachePolicy(new Response("x", { headers: { "Cache-Control": "public, max-age=21600" } }), 0);
    expect(r.headers.get("Cache-Control")).toBe("public, max-age=21600");
    expect(r.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
  });

  it("durum, durum metni, gövde ve diğer başlıkları korur", async () => {
    const r = withCachePolicy(
      new Response("yok", { status: 404, statusText: "Not Found", headers: { "Content-Type": "text/html" } }),
      60,
    );
    expect(r.status).toBe(404);
    expect(r.statusText).toBe("Not Found");
    expect(r.headers.get("Content-Type")).toBe("text/html");
    expect(await r.text()).toBe("yok");
  });

  it("başlıkları değiştirilemeyen yanıtta da çalışır", () => {
    const r = withCachePolicy(Response.redirect("https://tramerli.com/hesapla", 308), 0);
    expect(r.status).toBe(308);
    expect(r.headers.get("Location")).toBe("https://tramerli.com/hesapla");
    expect(r.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
  });

  it("gövdesiz yanıtı (304) gövdesiz bırakır", () => {
    const r = withCachePolicy(new Response(null, { status: 304, headers: { ETag: '"1"' } }), 0);
    expect(r.status).toBe(304);
    expect(r.body).toBeNull();
    expect(r.headers.get("ETag")).toBe('"1"');
  });
});
