import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

const START_YEAR = 2005;
const END_YEAR = 2026;

// Tüm botlara tüm siteyi aç; sitemap'i işaret et. Gizli alan yok.
export default function robots(): MetadataRoute.Robots {
  const vehicleSitemaps: string[] = [];
  for (let y = START_YEAR; y <= END_YEAR; y++) {
    vehicleSitemaps.push(`${SITE_URL}/hesapla/sitemap/${y}.xml`);
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
    },
    sitemap: [`${SITE_URL}/sitemap.xml`, ...vehicleSitemaps],
    host: SITE_URL,
  };
}
