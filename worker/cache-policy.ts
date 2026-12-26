// Workers Cache politikası. Başlıksız yanıt da 2 saat saklandığı için her yanıta
// açık bir karar yazılır. Cache anahtarı yol + sorgu dizesidir; bu yüzden yalnızca
// listedeki yollar ve sorgu anahtarları saklanır.

export type Source = "blood" | "next";

/**
 * Blood sayfaları 30 gün: veri değişince cache'i cache-purge.ts temizler. Next sayfaları kısa kalmalı:
 * altlarındaki sorgu cache'i (lib/cache.ts) temizlenemez ve 30 günlük bir sayfaya eski veri koyabilirdi.
 */
const EDGE_SECONDS: Record<Source, number> = { blood: 2_592_000, next: 10_800 };
const NOT_FOUND_SECONDS = 60;

/** [yol deseni, izinli sorgu anahtarları] */
const ROUTES: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
  [/^\/$/, []],
  [/^\/hesapla(\/\d{4})?$/, []],
  [/^\/hesapla\/\d{4}\/[^/]+$/, ["sayfa"]],
  [/^\/hesapla\/\d{4}\/[^/]+\/[^/]+$/, ["t", "paylas"]],
  [/^\/bul$/, []],
  [/^\/bul\/[^/]+$/, ["n", "m"]],
  [/^\/istatistikler\/([^/]+|ikinci-el-devir\/[^/]+)$/, []],
  [/^\/rehber(\/[^/]+)?$/, []],
  [/^\/api\/years(\/[^/]+\/brands(\/[^/]+\/models)?)?$/, []],
  [/^\/api\/fx$/, []],
  [/^\/api\/catalog\/[^/]+\/[^/]+\/[^/]+\/prices$/, []],
  [/^\/(sitemap|sitemap-pages)\.xml$/, []],
  [/^\/hesapla\/sitemap\/[^/]+\.xml$/, []],
  [/^\/robots\.txt$/, []],
];

/** Yanıtın kenarda kaç saniye saklanacağı; 0 = saklama. */
export function edgeSeconds(method: string, url: URL, status: number, source: Source): number {
  if (method !== "GET" && method !== "HEAD") return 0;
  // 304, saklanan 200'ü doğrular; farklı bir karar kaydın yenilenmesini engellerdi.
  if (status !== 200 && status !== 304 && status !== 404) return 0;

  const route = ROUTES.find(([pattern]) => pattern.test(url.pathname));
  if (!route) return 0;

  const [, allowedKeys] = route;
  if ([...url.searchParams.keys()].some((key) => !allowedKeys.includes(key))) return 0;

  return status === 404 ? NOT_FOUND_SECONDS : EDGE_SECONDS[source];
}

/** `edgeSeconds` kararını başlıklara yazan yeni bir yanıt döner. */
export function withCachePolicy(res: Response, seconds: number): Response {
  // Gelen yanıtın başlıkları değiştirilemez olabilir (ör. fetch), o yüzden kopyalanır.
  const out = new Response(res.body, res);

  if (seconds > 0) {
    out.headers.set("Cloudflare-CDN-Cache-Control", `max-age=${seconds}, stale-if-error=0`);
    out.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  } else {
    out.headers.set("Cloudflare-CDN-Cache-Control", "no-store");
    if (!out.headers.has("Cache-Control")) out.headers.set("Cache-Control", "no-store");
  }

  return out;
}
