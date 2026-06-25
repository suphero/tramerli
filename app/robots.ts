import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Tüm botlara tüm siteyi aç; tek giriş noktası olarak sitemap INDEX'i işaret et.
// /sitemap.xml index'i statik sayfa sitemap'i + tüm yıl-shard'larına referans verir,
// bu yüzden burada tek satır yeter.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
