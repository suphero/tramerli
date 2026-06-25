import { SITE_URL, FIRST_YEAR, LAST_YEAR } from "@/lib/site";

// Sitemap INDEX — tek giriş noktası. Statik sayfa sitemap'i + yıla bölünmüş araç
// sitemap shard'larına işaret eder. (Next.js generateSitemaps çalışan bir index
// üretmediği için elle, tam kontrollü yazıyoruz; /sitemap.xml'i Search Console'a
// tek başına verince Google buradan tüm shard'lara ulaşır.)
export function GET() {
  const sitemaps = [`${SITE_URL}/sitemap-pages.xml`];
  for (let y = FIRST_YEAR; y <= LAST_YEAR; y++) {
    sitemaps.push(`${SITE_URL}/hesapla/sitemap/${y}.xml`);
  }
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    sitemaps.map((s) => `  <sitemap><loc>${s}</loc></sitemap>`).join("\n") +
    `\n</sitemapindex>\n`;
  return new Response(body, {
    headers: { "Content-Type": "application/xml" },
  });
}
