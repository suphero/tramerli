import { SITE_URL } from "@/lib/site";
import { GUIDE_SLUGS } from "@/lib/guides";
import { PRESET_SLUGS } from "@/lib/presets";
import { STAT_SLUGS } from "@/lib/stats-pages";
import { PROVINCES } from "@/lib/provinces";

// Statik üst sayfalar (/, /hesapla, /rehber + rehber sayfaları). Araç URL'leri yıla
// bölünmüş /hesapla/sitemap/{yıl}.xml shard'larında; hepsi /sitemap.xml index'inde toplanır.
export function GET() {
  const pages: { loc: string; priority: string }[] = [
    { loc: SITE_URL, priority: "1.0" },
    { loc: `${SITE_URL}/hesapla`, priority: "0.9" },
    { loc: `${SITE_URL}/rehber`, priority: "0.6" },
    ...GUIDE_SLUGS.map((slug) => ({
      loc: `${SITE_URL}/rehber/${slug}`,
      priority: "0.6",
    })),
    { loc: `${SITE_URL}/bul`, priority: "0.7" },
    ...PRESET_SLUGS.map((slug) => ({
      loc: `${SITE_URL}/bul/${slug}`,
      priority: "0.7",
    })),
    ...STAT_SLUGS.map((slug) => ({
      loc: `${SITE_URL}/istatistikler/${slug}`,
      priority: "0.7",
    })),
    { loc: `${SITE_URL}/istatistikler/illere-gore-devir`, priority: "0.7" },
    { loc: `${SITE_URL}/istatistikler/markaya-gore-kayit`, priority: "0.7" },
    { loc: `${SITE_URL}/istatistikler/ortalama-arac-yasi`, priority: "0.7" },
    // 81 il devir sayfası — hub'dan biraz daha düşük öncelik (spec).
    ...PROVINCES.map((p) => ({
      loc: `${SITE_URL}/istatistikler/ikinci-el-devir/${p.slug}`,
      priority: "0.6",
    })),
  ];
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    pages
      .map(
        (p) =>
          `  <url><loc>${p.loc}</loc><changefreq>monthly</changefreq><priority>${p.priority}</priority></url>`,
      )
      .join("\n") +
    `\n</urlset>\n`;
  return new Response(body, {
    headers: { "Content-Type": "application/xml" },
  });
}
