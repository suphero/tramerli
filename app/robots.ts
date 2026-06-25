import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Tüm botlara tüm siteyi aç; sitemap'i işaret et. Gizli alan yok.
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
