import { SITE_URL } from "@/lib/site";
import { getCatalogYears } from "@/lib/catalog";

// Rendered at runtime, not at build (then stored at the edge, worker/cache-policy.ts):
// the shard list must mirror the real catalog years (see getCatalogYears).
export const dynamic = "force-dynamic";

// Sitemap INDEX — tek giriş noktası. Statik sayfa sitemap'i + yıla bölünmüş araç
// sitemap shard'larına işaret eder. (Next.js generateSitemaps çalışan bir index
// üretmediği için elle, tam kontrollü yazıyoruz; /sitemap.xml'i Search Console'a
// tek başına verince Google buradan tüm shard'lara ulaşır.) Yıllar backend
// /years'ten dinamik gelir; sistemde olmayan yıl (örn. 2005) listelenmez ve yeni
// yıl için kod değişikliği gerekmez. Geçici kesintide sadece sayfa sitemap'i kalır.
export async function GET() {
  const years = await getCatalogYears().catch(() => []);
  const sitemaps = [
    `${SITE_URL}/sitemap-pages.xml`,
    ...years.map((y) => `${SITE_URL}/hesapla/sitemap/${y}.xml`),
  ];
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    sitemaps.map((s) => `  <sitemap><loc>${s}</loc></sitemap>`).join("\n") +
    `\n</sitemapindex>\n`;
  return new Response(body, {
    headers: { "Content-Type": "application/xml" },
  });
}
