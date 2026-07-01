import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { getYearUrls, getCatalogBrands, getCatalogYears, getYearSummary } from "@/lib/catalog";

// Force dynamic rendering: the sitemap is fetched live on every request.
// This prevents the route being prerendered empty at build time (when the
// backend is unreachable) and avoids the broken revalidateTag flow that
// results from a failed build-time fetch never registering cache tags.
export const dynamic = "force-dynamic";

// One sitemap shard per model year; served at /hesapla/sitemap/[id].xml.
// The shard list is the real set of years in the catalog (backend /years),
// so an empty year is never advertised and a new model year needs no code
// change. On a transient backend outage we emit no shards; the next request
// retries (the route is force-dynamic).
export async function generateSitemaps() {
  const years = await getCatalogYears().catch(() => []);
  return years.map((y) => ({ id: y }));
}

// In Next.js v16 `id` is a Promise<string> (see Version History in sitemap.md).
export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const year = Number(await props.id);

  // Fetch all URL pairs, brands and the data window for this year (live per
  // request, since this route is force-dynamic). The .catch() guards against
  // a temporarily unavailable API: return a partial sitemap rather than 500.
  const [pairs, brands, summary] = await Promise.all([
    getYearUrls(year).catch(() => []),
    getCatalogBrands(year).catch(() => []),
    getYearSummary(year).catch(() => null),
  ]);

  // Data-freshness stamp: the TSB list is monthly, so every page in this
  // shard was last (re)generated when the latest period's window opened.
  // Signals crawlers to re-fetch after each monthly ingest.
  const stamp = summary?.valid_from ? { lastModified: summary.valid_from } : {};

  const entries: MetadataRoute.Sitemap = [];

  // Year hub: /hesapla/2024
  entries.push({
    url: `${SITE_URL}/hesapla/${year}`,
    changeFrequency: "monthly",
    ...stamp,
  });

  // Brand hubs for this year: /hesapla/2024/toyota
  for (const brand of brands) {
    entries.push({
      url: `${SITE_URL}/hesapla/${year}/${brand.slug}`,
      changeFrequency: "monthly",
      ...stamp,
    });
  }

  // Leaf URLs: /hesapla/2024/toyota/corolla
  for (const p of pairs) {
    entries.push({
      url: `${SITE_URL}/hesapla/${year}/${p.brand_slug}/${p.model_slug}`,
      changeFrequency: "monthly",
      ...stamp,
    });
  }

  return entries;
}
