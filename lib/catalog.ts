import "server-only";
// Page-facing reads are wrapped in React cache(): generateMetadata and the
// page component call the same functions in one render (e.g. getVehicle on
// the leaf page), and per-request memoization dedupes that to a single run.
// Keys are the primitive arguments. Distinct from `cached()` (Workers Cache
// API), which persists across requests with a TTL — cache() lives for one
// render only and is a passthrough outside RSC (route handlers, tests).
import { cache } from "react";
import type { MonthPrice } from "@/lib/api";
import { getDb } from "@/lib/d1";
import * as svc from "@/lib/catalog-service";
import type { SearchFilters } from "@/lib/db";
import * as svcDb from "@/lib/db";
import { cached } from "@/lib/cache";
import { medianByYear, type YearPrice } from "@/lib/depreciation";
import type { StatPoint } from "@/lib/stats";

// Data changes monthly (data-as-migrations, see backend CLAUDE.md), so staleness
// of up to 6h is invisible to users. These hot full-latest-period-scan reads take
// 3h of that; the Next page built from them is then stored at the edge for
// another 3h (worker/cache-policy.ts).
export const CATALOG_TTL_SECONDS = 10800;

export type CatalogItem = { code: number; name: string; slug: string };
export type Vehicle = {
  year: number; brand: CatalogItem; model: CatalogItem;
  current_price: number; price_valid_from: string; price_valid_to: string; years: number[];
};
export type UrlPair = { brand_slug: string; model_slug: string };

// Real set of model years present in the catalog (D1 `years`). Sitemap
// shards + index are driven by this so they never advertise empty years
// (e.g. 2005) and pick up a new model year automatically — no yearly code bump.
// Defensive: dedupe, drop non-integers and sort ascending so the output is
// stable regardless of D1 ordering.
export const getCatalogYears = cache(async (): Promise<number[]> => {
  return cached("catalog-years", CATALOG_TTL_SECONDS, async () => {
    const years = await svc.getYearsList(getDb());
    return [...new Set(years)].filter((y) => Number.isInteger(y)).sort((a, b) => a - b);
  });
});
export const getCatalogBrands = cache(async (year: number): Promise<CatalogItem[]> => {
  return cached(`catalog-brands-${year}`, CATALOG_TTL_SECONDS, () => svc.getBrandsSlugged(getDb(), year));
});
export const getCatalogModels = cache(async (year: number, brandSlug: string): Promise<CatalogItem[]> => {
  return (await svc.getModelsSlugged(getDb(), year, brandSlug)) ?? [];
});
export const getVehicle = cache(
  async (year: number, brandSlug: string, modelSlug: string): Promise<Vehicle | null> => {
    return svc.getVehicleDetail(getDb(), year, brandSlug, modelSlug);
  }
);
export async function getYearUrls(year: number): Promise<UrlPair[]> {
  return svc.getYearUrlPairs(getDb(), year);
}
export const getPriceHistory = cache(
  async (year: number, brandSlug: string, modelSlug: string): Promise<MonthPrice[]> => {
    return (await svc.getPriceHistoryBySlug(getDb(), year, brandSlug, modelSlug)) ?? [];
  }
);

export type FinderRow = {
  year: number; brand: CatalogItem; model: CatalogItem; current_price: number;
  nominal_change: number; real_change: number; start_price: number; end_period: number; start_period: number;
};

export async function searchVehicles(params: Record<string, string | number>): Promise<FinderRow[]> {
  const num = (k: string) => (params[k] !== undefined && params[k] !== "" ? Number(params[k]) : null);
  const f: SearchFilters = {
    sort: (params.sort as string) || "price_desc",
    yearMin: num("year_min"), yearMax: num("year_max"),
    priceMin: num("price_min"), priceMax: num("price_max"),
    limit: num("limit") ?? 50, offset: num("offset") ?? 0,
    basis: params.basis === "usd" ? "usd" : "enflasyon",
  };
  // Only the filterless `/bul` presets (no year/price range) are cacheable —
  // they're the hot, full-latest-period-scan queries. Filtered/interactive
  // finder queries stay live.
  const isFilterless = f.yearMin == null && f.yearMax == null && f.priceMin == null && f.priceMax == null;
  if (!isFilterless) return svc.searchSlugged(getDb(), f);
  const key = `search-${f.sort ?? "price_desc"}-${f.basis}-${f.limit ?? ""}-${f.offset ?? ""}`;
  return cached(key, CATALOG_TTL_SECONDS, () => svc.searchSlugged(getDb(), f));
}

export type YearSummary = {
  min_price: number; max_price: number; brand_count: number; model_count: number;
  valid_from: string; valid_to: string;
};
export type BrandModel = { code: number; name: string; slug: string; price: number };
export type BrandSummary = { models: BrandModel[]; valid_from: string; valid_to: string; years: number[] };

export const getYearSummary = cache(async (year: number): Promise<YearSummary | null> => {
  return cached(`year-summary-${year}`, CATALOG_TTL_SECONDS, () => svc.getYearSummaryOut(getDb(), year));
});
export const getBrandSummary = cache(async (year: number, brandSlug: string): Promise<BrandSummary | null> => {
  return cached(`brand-summary-${year}-${brandSlug}`, CATALOG_TTL_SECONDS, () =>
    svc.getBrandSummaryOut(getDb(), year, brandSlug)
  );
});

export type { StatPoint };
export type StatBreakdown = { period: number; rows: { vehicleType: string; value: number }[] };

export const getStatsSeries = cache(async (metric: string, vehicleType: string = "toplam"): Promise<StatPoint[]> => {
  return cached(`stats-series-${metric}-${vehicleType}`, CATALOG_TTL_SECONDS, () =>
    svcDb.vehicleStatsSeries(getDb(), metric, vehicleType)
  );
});

export const getStatsBreakdown = cache(async (metric: string): Promise<StatBreakdown | null> => {
  return cached(`stats-breakdown-${metric}`, CATALOG_TTL_SECONDS, async () => {
    const period = await svcDb.vehicleStatsLatestPeriod(getDb(), metric);
    if (period === null) return null;
    return { period, rows: await svcDb.vehicleStatsBreakdown(getDb(), metric, period) };
  });
});

// "yasa göre değer kaybı" presets: model-level pairs (same model, two model
// years) or marka-level medians across those pairs. SAME key schema as
// app/api/search/route.ts's AGE_SORTS branch so the page's first-page SSR
// fetch and the client's switch/load-more fetches (via that route) share
// Workers Cache entries at matching (sort, level, metric, n, limit, offset).
export const getAgeRows = cache(
  async (
    level: "model" | "marka",
    sort: svcDb.AgeSort,
    n: number,
    m: svcDb.AgeMetric,
    limit: number,
    offset: number
  ): Promise<svc.AgeModelRowOut[] | svc.AgeBrandRowOut[]> => {
    const key = `age-${sort}-${level}-${m}-${n}-${limit}-${offset}`;
    const f = { n, sort, metric: m, limit, offset };
    return cached<svc.AgeModelRowOut[] | svc.AgeBrandRowOut[]>(key, CATALOG_TTL_SECONDS, () =>
      level === "model" ? svc.searchAgeModelsSlugged(getDb(), f) : svc.searchAgeBrandsSlugged(getDb(), f)
    );
  }
);

export const getBrandYearMedians = cache(async (brandCode: number): Promise<YearPrice[]> => {
  return cached(`brand-year-medians-${brandCode}`, CATALOG_TTL_SECONDS, async () =>
    medianByYear(await svcDb.brandPricesByYear(getDb(), brandCode))
  );
});

export const getModelYearPrices = cache(async (brandCode: number, modelCode: number): Promise<YearPrice[]> =>
  svcDb.modelPricesByYear(getDb(), brandCode, modelCode)
);

export type { ProvinceStatRow } from "@/lib/db";

export const getProvinceSeries = cache(async (code: string, metric: string = "devir"): Promise<StatPoint[]> => {
  return cached(`province-series-${metric}-${code}`, CATALOG_TTL_SECONDS, () =>
    svcDb.provinceSeries(getDb(), code, metric)
  );
});

export const getProvinceSnapshot = cache(async (metric: string = "devir"): Promise<svcDb.ProvinceStatRow[]> => {
  return cached(`province-snapshot-${metric}`, CATALOG_TTL_SECONDS, () => svcDb.provinceSnapshot(getDb(), metric));
});

export type { BrandStatRow } from "@/lib/db";

// Tek akış (metric 'kayit_marka' sabit), tek cache anahtarı — province_stats'ın
// aksine metric parametrize edilmedi (bkz. lib/db.ts brandStatsSnapshot).
export const getBrandStatsSnapshot = cache(async (): Promise<svcDb.BrandStatRow[]> => {
  return cached("brand-stats-snapshot", CATALOG_TTL_SECONDS, () => svcDb.brandStatsSnapshot(getDb()));
});

export type { ModelYearStatRow } from "@/lib/db";

// Yıllık veri → cache çok etkili; tek anahtar (tek akış). Tüm satırları döner (trend için).
export const getModelYearStats = cache(async (): Promise<svcDb.ModelYearStatRow[]> => {
  return cached("model-year-stats", CATALOG_TTL_SECONDS, () => svcDb.modelYearStats(getDb()));
});

export const getFxMap = cache(async (): Promise<Record<string, number>> => {
  return cached("fx-map", CATALOG_TTL_SECONDS, async () => {
    const rows = await svcDb.fxAll(getDb());
    return Object.fromEntries(rows.map((r) => [String(r.period), r.usd]));
  });
});
