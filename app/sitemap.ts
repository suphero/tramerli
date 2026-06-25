import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Statik iki sayfa. İleride programmatic (marka/model/yıl) sayfalar
// eklendiğinde buraya map'lenerek genişletilir.
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: SITE_URL,
      lastModified,
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/hesapla`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.9,
    },
  ];
}
