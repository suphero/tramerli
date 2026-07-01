import type { MonthPrice } from "@/lib/api";

export type CatalogItem = { code: number; name: string; slug: string };
export type Vehicle = {
  year: number;
  brand: CatalogItem;
  model: CatalogItem;
  current_price: number;
  price_valid_from: string;
  price_valid_to: string;
  years: number[];
};
export type UrlPair = { brand_slug: string; model_slug: string };

// Server components must call the backend over the internal Docker network;
// the browser uses the public URL. API_INTERNAL_URL is only set server-side.
export function catalogBase(): string {
  const url = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;
  if (!url) throw new Error("API base URL is not set");
  return url.replace(/\/$/, "");
}

// Always fetched live (no ISR): the Cloudflare deploy uses a read-only
// static-assets cache that can't store/revalidate runtime output, so catalog
// data is read fresh from the backend on every request. Backend data updates
// (migrations) therefore show up immediately, with no revalidateTag needed.
async function get<T>(path: string): Promise<T | null> {
  // Server-side fetches from a serverless host (e.g. Netlify) leave datacenter IPs
  // that Cloudflare's bot protection in front of the backend rejects with 403. A
  // shared-secret header lets a Cloudflare WAF "Skip" rule allow them. The key is a
  // server-only env (NEVER NEXT_PUBLIC_*), so it is absent from browser bundles —
  // real browsers pass Cloudflare on their own and need no header.
  const headers: Record<string, string> = {};
  const proxyKey = process.env.CATALOG_PROXY_KEY;
  if (proxyKey) headers["x-tramerli-proxy-key"] = proxyKey;

  const res = await fetch(catalogBase() + path, {
    headers,
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`catalog ${path} failed (${res.status})`);
  return (await res.json()) as T;
}

// Real set of model years present in the catalog (backend /years). Sitemap
// shards + index are driven by this so they never advertise empty years
// (e.g. 2005) and pick up a new model year automatically — no yearly code bump.
// Defensive: dedupe, drop non-integers and sort ascending so the output is
// stable regardless of backend ordering.
export async function getCatalogYears(): Promise<number[]> {
  const years = (await get<number[]>(`/years`)) ?? [];
  return [...new Set(years)].filter((y) => Number.isInteger(y)).sort((a, b) => a - b);
}

export async function getCatalogBrands(year: number): Promise<CatalogItem[]> {
  return (await get<CatalogItem[]>(`/catalog/${year}`)) ?? [];
}
export async function getCatalogModels(year: number, brandSlug: string): Promise<CatalogItem[]> {
  return (await get<CatalogItem[]>(`/catalog/${year}/${brandSlug}`)) ?? [];
}
export async function getVehicle(year: number, brandSlug: string, modelSlug: string): Promise<Vehicle | null> {
  return get<Vehicle>(`/catalog/${year}/${brandSlug}/${modelSlug}`);
}
export async function getYearUrls(year: number): Promise<UrlPair[]> {
  return (await get<UrlPair[]>(`/catalog/${year}/urls`)) ?? [];
}

export async function getPriceHistory(
  year: number,
  brandSlug: string,
  modelSlug: string,
): Promise<MonthPrice[]> {
  return (await get<MonthPrice[]>(`/catalog/${year}/${brandSlug}/${modelSlug}/prices`)) ?? [];
}

export type FinderRow = {
  year: number;
  brand: CatalogItem;
  model: CatalogItem;
  current_price: number;
  nominal_change: number;
  real_change: number;
  start_price: number;
  end_period: number;
  start_period: number;
};

// Always live (no ISR): same read-only-cache constraint as the rest of catalog.
export async function searchVehicles(
  params: Record<string, string | number>,
): Promise<FinderRow[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  }
  return (await get<FinderRow[]>(`/catalog/search?${qs.toString()}`)) ?? [];
}

export type YearSummary = {
  min_price: number;
  max_price: number;
  brand_count: number;
  model_count: number;
  valid_from: string;
  valid_to: string;
};
export type BrandModel = { code: number; name: string; slug: string; price: number };
export type BrandSummary = {
  models: BrandModel[];
  valid_from: string;
  valid_to: string;
  years: number[];
};

export async function getYearSummary(year: number): Promise<YearSummary | null> {
  return get<YearSummary>(`/catalog/${year}/summary`);
}
export async function getBrandSummary(year: number, brandSlug: string): Promise<BrandSummary | null> {
  return get<BrandSummary>(`/catalog/${year}/${brandSlug}/summary`);
}
