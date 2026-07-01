import "server-only";
// Server-only assembly layer. Ports internal/api/{catalog,summary,search,handlers}.go:
// slug resolution, calculate orchestration, search + slug mapping.
import type { D1Database } from "@cloudflare/workers-types";
import { slugMaps } from "@/lib/slug";
import { calculate, calculateSeries } from "@/lib/calc";
import * as db from "@/lib/db";

export type SlugItem = { code: number; name: string; slug: string };
export type VehicleOut = {
  year: number; brand: SlugItem; model: SlugItem;
  current_price: number; price_valid_from: string; price_valid_to: string; years: number[];
};
export type UrlPairOut = { brand_slug: string; model_slug: string };
export type MonthPriceOut = { period: string; price: number; valid_from: string; valid_to: string };
export type YearSummaryOut = {
  min_price: number; max_price: number; brand_count: number; model_count: number;
  valid_from: string; valid_to: string;
};
export type BrandModelOut = { code: number; name: string; slug: string; price: number };
export type BrandSummaryOut = { models: BrandModelOut[]; valid_from: string; valid_to: string; years: number[] };
export type FinderRowOut = {
  year: number; brand: SlugItem; model: SlugItem; current_price: number;
  nominal_change: number; real_change: number; start_price: number; end_period: number; start_period: number;
};
export type CalcReqInput = {
  brand_code: number; model_code: number; year: number;
  tramers: { date: string; amount: number }[];
};
export type CalcOut = {
  current_price: number; total_ratio: number; current_tramer: number; value_with_tramer: number;
  price_valid_from: string; price_valid_to: string; warnings: string[]; monthly: { period: string; tramersiz: number; tramerli: number }[];
};

export async function getYearsList(d: D1Database): Promise<number[]> {
  return db.listYears(d);
}

export async function getBrandsSlugged(d: D1Database, year: number): Promise<SlugItem[]> {
  const brands = await db.listBrands(d, year);
  const { slugByCode } = slugMaps(brands);
  return brands.map((b) => ({ code: b.code, name: b.name, slug: slugByCode.get(b.code)! }));
}

export async function getModelsSlugged(d: D1Database, year: number, brandSlug: string): Promise<SlugItem[] | null> {
  const brands = await db.listBrands(d, year);
  const bCode = slugMaps(brands).codeBySlug.get(brandSlug);
  if (bCode === undefined) return null;
  const models = await db.listModels(d, year, bCode);
  const { slugByCode } = slugMaps(models);
  return models.map((m) => ({ code: m.code, name: m.name, slug: slugByCode.get(m.code)! }));
}

export async function getVehicleDetail(
  d: D1Database, year: number, brandSlug: string, modelSlug: string
): Promise<VehicleOut | null> {
  const brands = await db.listBrands(d, year);
  const bMaps = slugMaps(brands);
  const bCode = bMaps.codeBySlug.get(brandSlug);
  if (bCode === undefined) return null;
  const bName = brands.find((b) => b.code === bCode)!.name;

  const models = await db.listModels(d, year, bCode);
  const mMaps = slugMaps(models);
  const mCode = mMaps.codeBySlug.get(modelSlug);
  if (mCode === undefined) return null;
  const mName = models.find((m) => m.code === mCode)!.name;

  const cur = await db.currentPrice(d, bCode, mCode, year);
  if (!cur) return null;
  const years = await db.modelYears(d, bCode, mCode);

  return {
    year,
    brand: { code: bCode, name: bName, slug: bMaps.slugByCode.get(bCode)! },
    model: { code: mCode, name: mName, slug: mMaps.slugByCode.get(mCode)! },
    current_price: cur.price, price_valid_from: cur.validFrom, price_valid_to: cur.validTo, years,
  };
}

export async function getYearUrlPairs(d: D1Database, year: number): Promise<UrlPairOut[]> {
  const pairs = await db.yearPairs(d, year);
  const allBrands = await db.listBrands(d, year);
  const brandSlugByCode = slugMaps(allBrands).slugByCode;

  const modelsByBrand = new Map<number, { code: number; name: string }[]>();
  for (const p of pairs) {
    const arr = modelsByBrand.get(p.brandCode) ?? [];
    arr.push({ code: p.modelCode, name: p.modelName });
    modelsByBrand.set(p.brandCode, arr);
  }
  const modelSlugByBrand = new Map<number, Map<number, string>>();
  for (const [bc, ms] of modelsByBrand) modelSlugByBrand.set(bc, slugMaps(ms).slugByCode);

  const out: UrlPairOut[] = [];
  for (const p of pairs) {
    const bs = brandSlugByCode.get(p.brandCode);
    const ms = modelSlugByBrand.get(p.brandCode)?.get(p.modelCode);
    if (!bs || !ms) continue; // never emit an unresolvable URL
    out.push({ brand_slug: bs, model_slug: ms });
  }
  return out;
}

export async function getPriceHistoryBySlug(
  d: D1Database, year: number, brandSlug: string, modelSlug: string
): Promise<MonthPriceOut[] | null> {
  const brands = await db.listBrands(d, year);
  const bCode = slugMaps(brands).codeBySlug.get(brandSlug);
  if (bCode === undefined) return null;
  const models = await db.listModels(d, year, bCode);
  const mCode = slugMaps(models).codeBySlug.get(modelSlug);
  if (mCode === undefined) return null;
  const hist = await db.priceHistory(d, bCode, mCode, year);
  if (hist.length === 0) return null;
  return hist.map((m) => ({ period: m.period, price: m.price, valid_from: m.validFrom, valid_to: m.validTo }));
}

export async function getYearSummaryOut(d: D1Database, year: number): Promise<YearSummaryOut | null> {
  const s = await db.yearSummary(d, year);
  if (!s) return null;
  return {
    min_price: s.minPrice, max_price: s.maxPrice, brand_count: s.brandCount,
    model_count: s.modelCount, valid_from: s.validFrom, valid_to: s.validTo,
  };
}

export async function getBrandSummaryOut(d: D1Database, year: number, brandSlug: string): Promise<BrandSummaryOut | null> {
  const brands = await db.listBrands(d, year);
  const bCode = slugMaps(brands).codeBySlug.get(brandSlug);
  if (bCode === undefined) return null;
  const allModels = await db.listModels(d, year, bCode);
  const slugByCode = slugMaps(allModels).slugByCode;
  const { models, validFrom, validTo } = await db.brandModelsWithPrice(d, year, bCode);
  const years = await db.brandYears(d, bCode);
  const out: BrandSummaryOut = { models: [], valid_from: validFrom, valid_to: validTo, years };
  for (const m of models) {
    const slug = slugByCode.get(m.code);
    if (!slug) continue;
    out.models.push({ code: m.code, name: m.name, slug, price: m.price });
  }
  return out;
}

export async function searchSlugged(d: D1Database, f: db.SearchFilters): Promise<FinderRowOut[]> {
  const rows = await db.searchVehicles(d, f);

  // Resolve slug maps for every distinct year and (year, brand) pair in
  // parallel. The row loop used to await these lazily one by one, so a mixed
  // 25-row page paid up to 1 + years + pairs SEQUENTIAL D1 round trips
  // (~22-26 on the /bul presets); now they all fly at once.
  const years = [...new Set(rows.map((r) => r.year))];
  const pairKeys = [...new Set(rows.map((r) => `${r.year}:${r.brand.code}`))];
  const [brandEntries, modelEntries] = await Promise.all([
    Promise.all(
      years.map(async (y) => [y, slugMaps(await db.listBrands(d, y)).slugByCode] as const)
    ),
    Promise.all(
      pairKeys.map(async (k) => {
        const [y, b] = k.split(":").map(Number);
        return [k, slugMaps(await db.listModels(d, y, b)).slugByCode] as const;
      })
    ),
  ]);
  const brandSlugByYear = new Map(brandEntries);
  const modelSlugByYB = new Map(modelEntries);

  const out: FinderRowOut[] = [];
  for (const row of rows) {
    const bSlug = brandSlugByYear.get(row.year)?.get(row.brand.code);
    const mSlug = modelSlugByYB.get(`${row.year}:${row.brand.code}`)?.get(row.model.code);
    if (!bSlug || !mSlug) continue; // unresolvable slug (data drift) — drop the row
    out.push({
      year: row.year,
      brand: { code: row.brand.code, name: row.brand.name, slug: bSlug },
      model: { code: row.model.code, name: row.model.name, slug: mSlug },
      current_price: row.price, nominal_change: row.nominalChange, real_change: row.realChange,
      start_price: row.startPrice, end_period: row.endPeriod, start_period: row.startPeriod,
    });
  }
  return out;
}

export async function runCalculate(d: D1Database, req: CalcReqInput): Promise<CalcOut | null> {
  const cur = await db.currentPrice(d, req.brand_code, req.model_code, req.year);
  if (!cur) return null;

  const warnings: string[] = [];
  const tramers: { priceAtDate: number; amount: number }[] = [];
  const dated: { date: string; priceAtDate: number; amount: number }[] = [];
  for (const t of req.tramers) {
    let price = await db.priceAt(d, req.brand_code, req.model_code, req.year, t.date);
    if (price === null) {
      price = await db.earliestPrice(d, req.brand_code, req.model_code, req.year);
      if (price !== null) warnings.push(`tramer date ${t.date} precedes available data; used earliest known price`);
    }
    const p = price ?? 0;
    tramers.push({ priceAtDate: p, amount: t.amount });
    dated.push({ date: t.date, priceAtDate: p, amount: t.amount });
  }

  const calc = calculate(cur.price, tramers);
  const allWarnings = [...warnings, ...calc.warnings];

  const hist = await db.priceHistory(d, req.brand_code, req.model_code, req.year);
  const monthly = calculateSeries(
    hist.map((m) => ({ period: m.validFrom, price: m.price, validTo: m.validTo })),
    dated
  );

  return {
    current_price: calc.currentPrice, total_ratio: calc.totalRatio, current_tramer: calc.currentTramer,
    value_with_tramer: calc.valueWithTramer, price_valid_from: cur.validFrom, price_valid_to: cur.validTo,
    warnings: allWarnings, monthly,
  };
}
