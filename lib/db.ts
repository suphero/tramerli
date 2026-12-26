import "server-only";
// Server-only D1 query layer. Ports tramerli-backend/internal/db/store.go.
// Every function takes the D1 binding explicitly (injected in tests).
//
// The hottest lookups (latestPricePeriod, listBrands, listModels) are wrapped
// in React cache(): within one RSC render they run at most once per argument
// tuple — slug resolution re-fetches them for every service call otherwise.
// Outside a render (route handlers, vitest) cache() is a passthrough, so
// behavior is identical there. Memoization keys include the `db` reference;
// getDb() returns the same binding object within a request, so keys are stable.
import { cache } from "react";
import type { D1Database } from "@cloudflare/workers-types";
import type { StatPoint } from "@/lib/stats";

export type Brand = { code: number; name: string };
export type Model = { code: number; name: string };
export type CurrentPriceInfo = { price: number; validFrom: string; validTo: string };
export type MonthPrice = { period: string; price: number; validFrom: string; validTo: string };
export type Pair = { brandCode: number; brandName: string; modelCode: number; modelName: string };
export type ModelPrice = { code: number; name: string; price: number };
export type YearSummaryRow = {
  minPrice: number; maxPrice: number; brandCount: number; modelCount: number;
  validFrom: string; validTo: string;
};
export type SearchFilters = {
  sort: string; yearMin?: number | null; yearMax?: number | null;
  priceMin?: number | null; priceMax?: number | null; limit: number; offset: number;
  basis?: "enflasyon" | "usd";
};
export type SearchRow = {
  year: number; brand: Brand; model: Model; price: number;
  nominalChange: number; realChange: number; startPrice: number;
  endPeriod: number; startPeriod: number;
};

async function scalarInt(db: D1Database, sql: string, ...args: unknown[]): Promise<number> {
  const row = await db.prepare(sql).bind(...args).first<{ v: number }>();
  return Number(row?.v ?? 0);
}

// Tamamlanmış son ay. Ingest (tramerli-ingest/src/write.ts) ayın fiyatlarını parça parça
// yazar ve source_files kaydını en son ekler; MAX(insurance_prices.period) yazım sürerken
// yarım ayı döndürür. Fiyat tablosu yalnızca source_files boşken (yerel/test) kullanılır.
export const latestPricePeriod = cache(async (db: D1Database): Promise<number | null> => {
  const p = await scalarInt(
    db,
    `SELECT COALESCE((SELECT MAX(year * 100 + month) FROM source_files),
                     (SELECT MAX(period) FROM insurance_prices), 0) AS v`
  );
  return p > 0 ? p : null;
});

export async function latestCommonPeriod(
  db: D1Database, basis: "enflasyon" | "usd" = "enflasyon"
): Promise<number | null> {
  const table = basis === "usd" ? "fx_index" : "cpi_index";
  const latest = await latestPricePeriod(db);
  if (latest === null) return null;
  const p = await scalarInt(
    db,
    `SELECT COALESCE(MAX(ip.period),0) AS v FROM insurance_prices ip
     WHERE ip.period <= ? AND EXISTS (SELECT 1 FROM ${table} c WHERE c.period = ip.period)`,
    latest
  );
  return p > 0 ? p : null;
}

export async function listYears(db: D1Database): Promise<number[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare("SELECT DISTINCT year FROM insurance_prices WHERE period = ? ORDER BY year DESC")
    .bind(period).all<{ year: number }>();
  return results.map((r) => r.year);
}

export const listBrands = cache(async (db: D1Database, year: number): Promise<Brand[]> => {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    // EXISTS: marka başına tek index probu (~200 satır). JOIN + DISTINCT aynı sonucu
    // yılın TÜM fiyat satırlarını gezerek üretiyordu (~10k satır/çağrı, D1 faturası).
    .prepare(`SELECT b.code, b.name FROM brands b
              WHERE EXISTS (SELECT 1 FROM insurance_prices ip
                            WHERE ip.period = ? AND ip.year = ? AND ip.brand_code = b.code)
              ORDER BY b.name`)
    .bind(period, year).all<Brand>();
  return results;
});

export const listModels = cache(async (db: D1Database, year: number, brandCode: number): Promise<Model[]> => {
  const { results } = await db
    .prepare(`SELECT m.code, m.name FROM models m
              JOIN model_years my ON my.brand_code = m.brand_code AND my.model_code = m.code
              WHERE my.year = ? AND m.brand_code = ? ORDER BY m.name`)
    .bind(year, brandCode).all<Model>();
  return results;
});

export async function priceAt(
  db: D1Database, brand: number, model: number, year: number, date: string
): Promise<number | null> {
  const row = await db
    .prepare(`SELECT price FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND year = ?
                AND valid_from <= ? AND valid_to > ?
              ORDER BY valid_from DESC LIMIT 1`)
    .bind(brand, model, year, date, date).first<{ price: number }>();
  return row ? row.price : null;
}

export async function earliestPrice(
  db: D1Database, brand: number, model: number, year: number
): Promise<number | null> {
  const row = await db
    .prepare(`SELECT price FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND year = ?
              ORDER BY period ASC LIMIT 1`)
    .bind(brand, model, year).first<{ price: number }>();
  return row ? row.price : null;
}

export async function currentPrice(
  db: D1Database, brand: number, model: number, year: number
): Promise<CurrentPriceInfo | null> {
  const row = await db
    .prepare(`SELECT price, valid_from AS validFrom, valid_to AS validTo FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND year = ?
              ORDER BY period DESC LIMIT 1`)
    .bind(brand, model, year).first<CurrentPriceInfo>();
  return row ?? null;
}

export async function priceHistory(
  db: D1Database, brand: number, model: number, year: number
): Promise<MonthPrice[]> {
  const { results } = await db
    .prepare(`SELECT valid_from AS period, price, valid_from AS validFrom, valid_to AS validTo
              FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND year = ? ORDER BY period ASC`)
    .bind(brand, model, year).all<MonthPrice>();
  return results;
}

export async function brandYears(db: D1Database, brandCode: number): Promise<number[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    // INDEXED BY şart: planner aksi hâlde sıralamadan kaçmak için idx_ip_period_year_brand'i
    // seçip dönemin tamamını (~80k satır) tarıyor. 0004 index'i düşerse bilinçli fail-loud.
    .prepare(`SELECT DISTINCT year FROM insurance_prices INDEXED BY idx_ip_period_covering
              WHERE brand_code = ? AND period = ? ORDER BY year`)
    .bind(brandCode, period).all<{ year: number }>();
  return results.map((r) => r.year);
}

export async function modelYears(db: D1Database, brand: number, model: number): Promise<number[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare("SELECT DISTINCT year FROM insurance_prices WHERE brand_code = ? AND model_code = ? AND period = ? ORDER BY year")
    .bind(brand, model, period).all<{ year: number }>();
  return results.map((r) => r.year);
}

export async function yearPairs(db: D1Database, year: number): Promise<Pair[]> {
  const { results } = await db
    .prepare(`SELECT b.code AS brandCode, b.name AS brandName, m.code AS modelCode, m.name AS modelName
              FROM model_years my
              JOIN brands b ON b.code = my.brand_code
              JOIN models m ON m.brand_code = my.brand_code AND m.code = my.model_code
              WHERE my.year = ? ORDER BY b.name, m.name`)
    .bind(year).all<Pair>();
  return results;
}

export async function brandModelsWithPrice(
  db: D1Database, year: number, brandCode: number
): Promise<{ models: ModelPrice[]; validFrom: string; validTo: string }> {
  const period = await latestPricePeriod(db);
  if (period === null) return { models: [], validFrom: "", validTo: "" };
  const { results } = await db
    .prepare(`SELECT m.code, m.name, ip.price, ip.valid_from AS validFrom, ip.valid_to AS validTo
              FROM models m
              JOIN insurance_prices ip ON ip.brand_code = m.brand_code AND ip.model_code = m.code
                AND ip.year = ? AND ip.period = ?
              WHERE m.brand_code = ? ORDER BY m.name`)
    .bind(year, period, brandCode).all<{ code: number; name: string; price: number; validFrom: string; validTo: string }>();
  const models = results.map((r) => ({ code: r.code, name: r.name, price: r.price }));
  const validFrom = results.length ? results[0].validFrom : "";
  const validTo = results.length ? results[0].validTo : "";
  return { models, validFrom, validTo };
}

export async function yearSummary(db: D1Database, year: number): Promise<YearSummaryRow | null> {
  const period = await latestPricePeriod(db);
  if (period === null) return null;
  const row = await db
    .prepare(`SELECT COALESCE(MIN(price),0) AS minPrice, COALESCE(MAX(price),0) AS maxPrice,
                     COUNT(DISTINCT brand_code) AS brandCount, COUNT(*) AS modelCount,
                     MIN(valid_from) AS validFrom, MIN(valid_to) AS validTo
              FROM insurance_prices WHERE year = ? AND period = ?`)
    .bind(year, period).first<YearSummaryRow>();
  if (!row || row.modelCount === 0) return null;
  return row;
}

export async function cpiIndex(db: D1Database, period: number): Promise<number | null> {
  const row = await db.prepare("SELECT idx FROM cpi_index WHERE period = ?").bind(period).first<{ idx: number }>();
  return row ? row.idx : null;
}

export async function fxIndex(db: D1Database, period: number): Promise<number | null> {
  const row = await db.prepare("SELECT usd FROM fx_index WHERE period = ?").bind(period).first<{ usd: number }>();
  return row ? row.usd : null;
}

export async function fxAll(db: D1Database): Promise<{ period: number; usd: number }[]> {
  const { results } = await db.prepare("SELECT period, usd FROM fx_index ORDER BY period ASC")
    .all<{ period: number; usd: number }>();
  return results;
}

export async function searchVehicles(db: D1Database, f: SearchFilters): Promise<SearchRow[]> {
  const dir = f.sort === "price_asc" || f.sort === "retention_asc" ? "ASC" : "DESC";

  if (f.sort === "retention_asc" || f.sort === "retention_desc") {
    const basis = f.basis ?? "enflasyon";
    const pEnd = await latestCommonPeriod(db, basis);
    if (pEnd === null) return [];
    const pStart = pEnd - 100;
    const baseEnd = basis === "usd" ? await fxIndex(db, pEnd) : await cpiIndex(db, pEnd);
    const baseStart = basis === "usd" ? await fxIndex(db, pStart) : await cpiIndex(db, pStart);
    if (!baseEnd || !baseStart) return [];
    const { results } = await db
      .prepare(`SELECT b.code AS bcode, b.name AS bname, m.code AS mcode, m.name AS mname,
                       e.year, e.price, st.price AS startPrice
                FROM insurance_prices e
                JOIN insurance_prices st INDEXED BY idx_ip_period_covering -- 0004 index'i şart; hata 'no such index' ise index düşmüş demektir (bilinçli fail-loud)
                  ON st.brand_code = e.brand_code AND st.model_code = e.model_code
                  AND st.year = e.year AND st.period = ?
                JOIN brands b ON b.code = e.brand_code
                JOIN models m ON m.brand_code = e.brand_code AND m.code = e.model_code
                WHERE e.period = ? AND st.price > 0
                  AND (?1 IS NULL OR e.year  >= ?1) AND (?2 IS NULL OR e.year  <= ?2)
                  AND (?3 IS NULL OR e.price >= ?3) AND (?4 IS NULL OR e.price <= ?4)
                ORDER BY (CAST(e.price AS REAL) / st.price) ${dir}, b.name, m.name
                LIMIT ?5 OFFSET ?6`
        .replace(/\?1/g, "?").replace(/\?2/g, "?").replace(/\?3/g, "?")
        .replace(/\?4/g, "?").replace(/\?5/g, "?").replace(/\?6/g, "?"))
      .bind(pStart, pEnd,
            f.yearMin ?? null, f.yearMin ?? null, f.yearMax ?? null, f.yearMax ?? null,
            f.priceMin ?? null, f.priceMin ?? null, f.priceMax ?? null, f.priceMax ?? null,
            f.limit, f.offset)
      .all<{ bcode: number; bname: string; mcode: number; mname: string; year: number; price: number; startPrice: number }>();
    return results.map((r) => {
      const ratio = r.price / r.startPrice;
      return {
        year: r.year, brand: { code: r.bcode, name: r.bname }, model: { code: r.mcode, name: r.mname },
        price: r.price, nominalChange: ratio - 1, realChange: ratio * (baseStart / baseEnd) - 1,
        startPrice: r.startPrice, endPeriod: pEnd, startPeriod: pStart,
      };
    });
  }

  const pEnd = await latestPricePeriod(db);
  if (pEnd === null) return [];
  const { results } = await db
    .prepare(`SELECT b.code AS bcode, b.name AS bname, m.code AS mcode, m.name AS mname, e.year, e.price
              FROM insurance_prices e
              JOIN brands b ON b.code = e.brand_code
              JOIN models m ON m.brand_code = e.brand_code AND m.code = e.model_code
              WHERE e.period = ?
                AND (? IS NULL OR e.year  >= ?) AND (? IS NULL OR e.year  <= ?)
                AND (? IS NULL OR e.price >= ?) AND (? IS NULL OR e.price <= ?)
              ORDER BY e.price ${dir}, b.name, m.name
              LIMIT ? OFFSET ?`)
    .bind(pEnd,
          f.yearMin ?? null, f.yearMin ?? null, f.yearMax ?? null, f.yearMax ?? null,
          f.priceMin ?? null, f.priceMin ?? null, f.priceMax ?? null, f.priceMax ?? null,
          f.limit, f.offset)
    .all<{ bcode: number; bname: string; mcode: number; mname: string; year: number; price: number }>();
  return results.map((r) => ({
    year: r.year, brand: { code: r.bcode, name: r.bname }, model: { code: r.mcode, name: r.mname },
    price: r.price, nominalChange: 0, realChange: 0, startPrice: 0, endPeriod: pEnd, startPeriod: 0,
  }));
}

export type VehicleStatPoint = StatPoint;

export async function vehicleStatsSeries(
  db: D1Database, metric: string, vehicleType: string
): Promise<VehicleStatPoint[]> {
  const { results } = await db
    .prepare("SELECT period, value FROM vehicle_stats WHERE metric = ? AND vehicle_type = ? ORDER BY period ASC")
    .bind(metric, vehicleType).all<VehicleStatPoint>();
  return results;
}

export async function vehicleStatsLatestPeriod(db: D1Database, metric: string): Promise<number | null> {
  const p = await scalarInt(db, "SELECT COALESCE(MAX(period),0) AS v FROM vehicle_stats WHERE metric = ?", metric);
  return p > 0 ? p : null;
}

export async function vehicleStatsBreakdown(
  db: D1Database, metric: string, period: number
): Promise<{ vehicleType: string; value: number }[]> {
  const { results } = await db
    .prepare(`SELECT vehicle_type AS vehicleType, value FROM vehicle_stats
              WHERE metric = ? AND period = ? ORDER BY value DESC`)
    .bind(metric, period).all<{ vehicleType: string; value: number }>();
  return results;
}

export type ProvinceStatRow = { code: string; period: number; value: number };

/** İlin TÜİK serisi (metric: 'devir' | 'kayit' | 'park', varsayılan 'devir'), period ASC. */
export async function provinceSeries(db: D1Database, code: string, metric: string = "devir"): Promise<StatPoint[]> {
  const { results } = await db
    .prepare("SELECT period, value FROM province_stats WHERE metric = ? AND province_code = ? ORDER BY period ASC")
    .bind(metric, code).all<StatPoint>();
  return results;
}

/** province_stats'taki verilen metriğin (varsayılan 'devir') en güncel dönemi; veri yoksa null. */
export async function provinceLatestPeriod(db: D1Database, metric: string = "devir"): Promise<number | null> {
  const p = await scalarInt(db, "SELECT COALESCE(MAX(period),0) AS v FROM province_stats WHERE metric = ?", metric);
  return p > 0 ? p : null;
}

/** Son İKİ dönemin (max + bir önceki DISTINCT period) tüm il satırları — harita
 *  hub'ının mutlak/değişim modları için tek kesit, verilen metriğe (varsayılan
 *  'devir') filtreli. Yalnız bir dönem varsa yalnızca o dönem döner (değişim
 *  modu üst katmanda gizlenir). */
export async function provinceSnapshot(db: D1Database, metric: string = "devir"): Promise<ProvinceStatRow[]> {
  const { results: periodRows } = await db
    .prepare("SELECT DISTINCT period FROM province_stats WHERE metric = ? ORDER BY period DESC LIMIT 2")
    .bind(metric).all<{ period: number }>();
  if (periodRows.length === 0) return [];
  const periods = periodRows.map((r) => r.period);
  const placeholders = periods.map(() => "?").join(", ");
  const { results } = await db
    .prepare(`SELECT province_code AS code, period, value FROM province_stats
              WHERE metric = ? AND period IN (${placeholders})
              ORDER BY period DESC, province_code ASC`)
    .bind(metric, ...periods).all<ProvinceStatRow>();
  return results;
}

// v1.1 (spec "v1.1 Revizyonu" madde 1): brand_stats'ın adları artık VERİDEN gelir
// (statik lib/tuik-brand-names.ts silindi) — brand_name PK'nın parçası ve NOT NULL,
// brand_code yalnız bilgi amaçlı (NULL olabilir). `name` alanı ekranın HER ZAMAN
// gösterdiği ham TÜİK etiketidir.
export type BrandStatRow = { name: string; code: string | null; period: number; value: number };

const BRAND_STATS_METRIC = "kayit_marka";

/** Son İKİ dönemin (max + bir önceki DISTINCT period) TÜM marka satırları —
 *  pay/MoM hesabı tek kesitte yapılsın diye (provinceSnapshot'ın MARKA-boyutlu
 *  eşi). metric sabit 'kayit_marka' (otomobil, TÜİK MARKA boyutu) — bugün tek
 *  akış olduğundan province_stats gibi parametrize edilmedi. Yalnız bir dönem
 *  varsa yalnızca o dönem döner (değişim modu üst katmanda gizlenir). */
export async function brandStatsSnapshot(db: D1Database): Promise<BrandStatRow[]> {
  const { results: periodRows } = await db
    .prepare("SELECT DISTINCT period FROM brand_stats WHERE metric = ? ORDER BY period DESC LIMIT 2")
    .bind(BRAND_STATS_METRIC).all<{ period: number }>();
  if (periodRows.length === 0) return [];
  const periods = periodRows.map((r) => r.period);
  const placeholders = periods.map(() => "?").join(", ");
  const { results } = await db
    .prepare(`SELECT brand_name AS name, brand_code AS code, period, value FROM brand_stats
              WHERE metric = ? AND period IN (${placeholders})
              ORDER BY period DESC, brand_name ASC`)
    .bind(BRAND_STATS_METRIC, ...periods).all<BrandStatRow>();
  return results;
}

export type ModelYearStatRow = { vehicleType: string; modelYear: string; period: number; value: number };

/** Araç parkı model-yılı satırlarının TAMAMI (period+model_year ASC) — yıllık, ~2.4k satır.
 *  Trend için tam seri gerektiğinden snapshot'la sınırlanmaz (province/brand'in aksine). */
export async function modelYearStats(db: D1Database): Promise<ModelYearStatRow[]> {
  const { results } = await db
    .prepare(`SELECT vehicle_type AS vehicleType, model_year AS modelYear, period, value
              FROM model_year_stats ORDER BY period ASC, model_year ASC`)
    .all<ModelYearStatRow>();
  return results;
}

/** model_year_stats'taki en güncel veri yılı; veri yoksa null. */
export async function modelYearLatestPeriod(db: D1Database): Promise<number | null> {
  const p = await scalarInt(db, "SELECT COALESCE(MAX(period),0) AS v FROM model_year_stats");
  return p > 0 ? p : null;
}

/** Birden çok yılın marka listesi TEK sorguda (marka slug çözümü için).
 *  Sıra yıl içinde listBrands ile AYNI (ORDER BY b.name) — slug çakışma
 *  soneklerinin determinizmi buna dayanır. */
export async function brandsForYears(db: D1Database, years: number[]): Promise<Map<number, Brand[]>> {
  const uniq = [...new Set(years)];
  const out = new Map<number, Brand[]>();
  if (uniq.length === 0) return out;
  const period = await latestPricePeriod(db);
  if (period === null) return out;
  const placeholders = uniq.map(() => "?").join(", ");
  const { results } = await db
    .prepare(`SELECT DISTINCT ip.year AS year, b.code, b.name
              FROM insurance_prices ip JOIN brands b ON b.code = ip.brand_code
              WHERE ip.period = ? AND ip.year IN (${placeholders})
              ORDER BY b.name`)
    .bind(period, ...uniq).all<{ year: number; code: number; name: string }>();
  for (const r of results) {
    const arr = out.get(r.year) ?? [];
    arr.push({ code: r.code, name: r.name });
    out.set(r.year, arr);
  }
  return out;
}

export type YearPriceRow = { year: number; price: number };

/** En güncel dönemde bir modelin tüm model yıllarının fiyatı (yaş eğrisi). */
export async function modelPricesByYear(
  db: D1Database, brandCode: number, modelCode: number
): Promise<YearPriceRow[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare(`SELECT year, price FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND period = ? ORDER BY year ASC`)
    .bind(brandCode, modelCode, period).all<YearPriceRow>();
  return results;
}

/** En güncel dönemde markanın TÜM (model, yıl) fiyat satırları — medyan üst katmanda. */
export async function brandPricesByYear(db: D1Database, brandCode: number): Promise<YearPriceRow[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    // INDEXED BY gerekçesi brandYears ile aynı.
    .prepare(`SELECT year, price FROM insurance_prices INDEXED BY idx_ip_period_covering
              WHERE brand_code = ? AND period = ? ORDER BY year ASC`)
    .bind(brandCode, period).all<YearPriceRow>();
  return results;
}

export type AgeModelRow = {
  brand: Brand; model: Model;
  toYear: number; fromYear: number;
  price: number;                 // fiyat(Y)
  dropAmount: number;            // fiyat(Y−N) − fiyat(Y)  (negatif = kayıp)
  dropRatio: number;             // dropAmount / fiyat(Y)
};
export type AgeSort = "age_drop_min" | "age_drop_max";
export type AgeMetric = "oran" | "tutar";

// Yalnız whitelist'ten string SQL'e eklenir — kullanıcı girdisi hiçbir zaman doğrudan interpolate edilmez.
const AGE_METRIC_COLUMN: Record<AgeMetric, "dropRatio" | "dropAmount"> = { oran: "dropRatio", tutar: "dropAmount" };
const AGE_SORT_DIR: Record<AgeSort, "DESC" | "ASC"> = { age_drop_min: "DESC", age_drop_max: "ASC" };

type AgePairSqlRow = {
  bcode: number; bname: string; mcode: number; mname: string;
  toYear: number; fromYear: number; price: number; dropAmount: number; dropRatio: number;
};

function toAgeModelRow(r: AgePairSqlRow): AgeModelRow {
  return {
    brand: { code: r.bcode, name: r.bname }, model: { code: r.mcode, name: r.mname },
    toYear: r.toYear, fromYear: r.fromYear, price: r.price,
    dropAmount: r.dropAmount, dropRatio: r.dropRatio,
  };
}

// Model başına EN YENİ (year, year−n) çifti (ROW_NUMBER + rn = 1). searchAgeModels ve
// allAgePairs bu çekirdeği paylaşır; biri sıralama/limit ekler, diğeri limitsiz döner.
const AGE_PAIRS_CORE_SQL = `
WITH pairs AS (
  SELECT e.brand_code, e.model_code, e.year AS toYear, (e.year - ?) AS fromYear,
         e.price AS price, (p.price - e.price) AS dropAmount,
         (p.price - e.price) * 1.0 / e.price AS dropRatio,
         ROW_NUMBER() OVER (PARTITION BY e.brand_code, e.model_code ORDER BY e.year DESC) AS rn
  FROM insurance_prices e
  JOIN insurance_prices p INDEXED BY idx_ip_period_covering -- 0004 index'i şart; hata 'no such index' ise index düşmüş demektir (bilinçli fail-loud)
    ON p.brand_code = e.brand_code AND p.model_code = e.model_code
   AND p.year = e.year - ? AND p.period = e.period
  WHERE e.period = ? AND e.price > 0 AND p.price > 0
)
SELECT b.code AS bcode, b.name AS bname, m.code AS mcode, m.name AS mname,
       toYear, fromYear, price, dropAmount, dropRatio
FROM pairs
JOIN brands b ON b.code = pairs.brand_code
JOIN models m ON m.brand_code = pairs.brand_code AND m.code = pairs.model_code
WHERE rn = 1`;

export async function searchAgeModels(
  db: D1Database,
  f: { n: number; sort: AgeSort; metric: AgeMetric; limit: number; offset: number }
): Promise<AgeModelRow[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const column = AGE_METRIC_COLUMN[f.metric];
  const dir = AGE_SORT_DIR[f.sort];
  const { results } = await db
    .prepare(`${AGE_PAIRS_CORE_SQL} ORDER BY ${column} ${dir}, b.name, m.name LIMIT ? OFFSET ?`)
    .bind(f.n, f.n, period, f.limit, f.offset)
    .all<AgePairSqlRow>();
  return results.map(toAgeModelRow);
}

/** Limitsiz — marka bazlı agregasyon için ham çiftler. */
export async function allAgePairs(db: D1Database, n: number): Promise<AgeModelRow[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare(AGE_PAIRS_CORE_SQL)
    .bind(n, n, period)
    .all<AgePairSqlRow>();
  return results.map(toAgeModelRow);
}
