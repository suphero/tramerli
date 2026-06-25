import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { getYearUrls, getCatalogBrands } from "@/lib/catalog";

// Revalidate once per day — catalog changes are infrequent.
export const revalidate = 86400;

const START_YEAR = 2005;
const END_YEAR = 2026;

// One sitemap shard per model year; served at /hesapla/sitemap/[id].xml.
// generateSitemaps() itself never fetches — the static year list is enough.
export async function generateSitemaps() {
  const years: { id: number }[] = [];
  for (let y = START_YEAR; y <= END_YEAR; y++) {
    years.push({ id: y });
  }
  return years;
}

// In Next.js v16 `id` is a Promise<string> (see Version History in sitemap.md).
export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const year = Number(await props.id);

  // Fetch all URL pairs and brands for this year.
  // During `npm run build` the backend is not reachable, so we tolerate
  // failure by catching errors and returning []. At request/revalidation
  // time the API will be available and the sitemap will be populated.
  const [pairs, brands] = await Promise.all([
    getYearUrls(year).catch(() => []),
    getCatalogBrands(year).catch(() => []),
  ]);

  const entries: MetadataRoute.Sitemap = [];

  // Year hub: /hesapla/2024
  entries.push({
    url: `${SITE_URL}/hesapla/${year}`,
    changeFrequency: "monthly",
  });

  // Brand hubs for this year: /hesapla/2024/toyota
  for (const brand of brands) {
    entries.push({
      url: `${SITE_URL}/hesapla/${year}/${brand.slug}`,
      changeFrequency: "monthly",
    });
  }

  // Leaf URLs: /hesapla/2024/toyota/corolla
  for (const p of pairs) {
    entries.push({
      url: `${SITE_URL}/hesapla/${year}/${p.brand_slug}/${p.model_slug}`,
      changeFrequency: "monthly",
    });
  }

  return entries;
}
