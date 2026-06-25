import type { MetadataRoute } from "next";
import { SITE_URL, FIRST_YEAR, LAST_YEAR } from "@/lib/site";
import { getYearUrls, getCatalogBrands } from "@/lib/catalog";

// Force dynamic rendering: the sitemap is fetched live on every request.
// This prevents the route being prerendered empty at build time (when the
// backend is unreachable) and avoids the broken revalidateTag flow that
// results from a failed build-time fetch never registering cache tags.
export const dynamic = "force-dynamic";

const START_YEAR = FIRST_YEAR;
const END_YEAR = LAST_YEAR;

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

  // Fetch all URL pairs and brands for this year (live per request, since
  // this route is force-dynamic). The .catch(() => []) guards against a
  // temporarily unavailable API: return a partial sitemap rather than 500.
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
