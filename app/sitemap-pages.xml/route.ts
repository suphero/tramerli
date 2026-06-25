import { SITE_URL } from "@/lib/site";

// Statik üst sayfalar (/, /hesapla). Araç URL'leri yıla bölünmüş
// /hesapla/sitemap/{yıl}.xml shard'larında; hepsi /sitemap.xml index'inde toplanır.
export function GET() {
  const pages: { loc: string; priority: string }[] = [
    { loc: SITE_URL, priority: "1.0" },
    { loc: `${SITE_URL}/hesapla`, priority: "0.9" },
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
