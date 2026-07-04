// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";
import * as svc from "@/lib/catalog-service";

const schema = ["0001_init.sql", "0002_idx_ip_period_year.sql", "0003_vehicle_stats.sql", "0004_idx_ip_period_covering.sql", "0005_province_stats.sql", "0006_brand_stats.sql", "0007_brand_stats_names.sql"]
  .map((f) => readFileSync(path.resolve(__dirname, "../d1/migrations/", f), "utf8"))
  .join("\n");
function seed(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  s.exec(`
    INSERT INTO years (year) VALUES (2020);
    INSERT INTO brands (code, name) VALUES (3, 'Ford');
    INSERT INTO brand_years (year, brand_code) VALUES (2020, 3);
    INSERT INTO models (brand_code, code, name) VALUES (3, 143, 'Focus'), (3, 200, 'Fiesta');
    INSERT INTO model_years (year, brand_code, model_code) VALUES (2020, 3, 143), (2020, 3, 200);
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (3, 143, 2020, 202401, '2024-01-01', '2024-02-01', 100000),
      (3, 143, 2020, 202405, '2024-05-01', '2024-06-01', 135000),
      (3, 200, 2020, 202405, '2024-05-01', '2024-06-01', 90000);
  `);
}
let D1: ReturnType<typeof makeTestD1>;
beforeEach(() => { D1 = makeTestD1(schema, seed) as unknown as ReturnType<typeof makeTestD1>; });

// Age (yaş) pair fixtures: a SEPARATE (year=2025/2026) price track for Focus/Fiesta at the
// SAME latest period (202405) the base `seed()` already established, so latestPricePeriod()
// stays unchanged and every plain price-search test above (which assumes exactly the base
// 2 rows) is untouched. Kept in dedicated D1 instances per age test, mirroring the existing
// `driftD1` pattern below rather than mutating the shared `seed()`.
function seedAge(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  seed(s);
  s.exec(`
    INSERT INTO model_years (year, brand_code, model_code) VALUES (2026, 3, 143), (2026, 3, 200);
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (3, 143, 2025, 202405, '2024-05-01', '2024-06-01', 800000),
      (3, 143, 2026, 202405, '2024-05-01', '2024-06-01', 1000000), -- Focus: -200000 / -0.2
      (3, 200, 2025, 202405, '2024-05-01', '2024-06-01', 180000),
      (3, 200, 2026, 202405, '2024-05-01', '2024-06-01', 200000);  -- Fiesta: -20000 / -0.1
  `);
}

// Ford's 3rd pair (≥3-pair positive median scenario), built on top of seedAge.
function seedAge3(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  seedAge(s);
  s.exec(`
    INSERT INTO models (brand_code, code, name) VALUES (3, 151, 'Kuga');
    INSERT INTO model_years (year, brand_code, model_code) VALUES (2026, 3, 151);
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (3, 151, 2025, 202405, '2024-05-01', '2024-06-01', 750000),
      (3, 151, 2026, 202405, '2024-05-01', '2024-06-01', 1000000); -- Kuga: -250000 / -0.25
  `);
}

describe("catalog-service", () => {
  it("getBrandsSlugged returns slugged brands", async () => {
    expect(await svc.getBrandsSlugged(D1 as never, 2020)).toEqual([{ code: 3, name: "Ford", slug: "ford" }]);
  });
  it("getVehicleDetail resolves slugs and current price", async () => {
    const v = await svc.getVehicleDetail(D1 as never, 2020, "ford", "focus");
    expect(v).not.toBeNull();
    expect(v!.current_price).toBe(135000);
    expect(v!.brand.slug).toBe("ford");
    expect(v!.model.slug).toBe("focus");
    expect(v!.years).toEqual([2020]);
  });
  it("getVehicleDetail returns null for an unknown slug", async () => {
    expect(await svc.getVehicleDetail(D1 as never, 2020, "ford", "nope")).toBeNull();
  });
  it("runCalculate matches the Go response shape", async () => {
    const out = await svc.runCalculate(D1 as never, {
      brand_code: 3, model_code: 143, year: 2020,
      tramers: [{ date: "2024-01-15", amount: 20000 }],
    });
    expect(out).not.toBeNull();
    expect(out!.current_price).toBe(135000);
    expect(out!.current_tramer).toBe(27000); // 135000 * (20000/100000)
    expect(out!.value_with_tramer).toBe(108000);
    expect(out!.monthly).toHaveLength(2);
  });

  it("runCalculate falls back to the earliest known price and warns when the tramer predates all data", async () => {
    const out = await svc.runCalculate(D1 as never, {
      brand_code: 3, model_code: 143, year: 2020,
      // 2023-06-15 is before the earliest period (2024-01-01), so priceAt() returns null
      // and runCalculate must fall back to earliestPrice() (100000, from period 202401).
      tramers: [{ date: "2023-06-15", amount: 20000 }],
    });
    expect(out).not.toBeNull();
    expect(out!.warnings).toEqual([
      "tramer date 2023-06-15 precedes available data; used earliest known price",
    ]);
    // current price 135000 * (20000 / 100000 earliest price) = 27000
    expect(out!.current_tramer).toBe(27000);
    expect(out!.value_with_tramer).toBe(108000);
  });

  it("runCalculate orders the per-tramer fallback warning before the calc exceeds-100% warning", async () => {
    const out = await svc.runCalculate(D1 as never, {
      brand_code: 3, model_code: 143, year: 2020,
      // Predates all data (triggers the fallback warning) AND is large enough relative to the
      // earliest known price (100000) that the total ratio (150000/100000 = 1.5) exceeds 100%
      // (triggers the calc warning). Both fire from a single tramer.
      tramers: [{ date: "2023-06-15", amount: 150000 }],
    });
    expect(out).not.toBeNull();
    expect(out!.warnings).toEqual([
      "tramer date 2023-06-15 precedes available data; used earliest known price",
      "total tramer ratio exceeds 100%; value clamped to 0",
    ]);
    expect(out!.total_ratio).toBe(1);
    expect(out!.current_tramer).toBe(135000);
    expect(out!.value_with_tramer).toBe(0);
  });

  it("getYearUrlPairs resolves brand/model slugs for every model_years pair", async () => {
    expect(await svc.getYearUrlPairs(D1 as never, 2020)).toEqual([
      { brand_slug: "ford", model_slug: "fiesta" },
      { brand_slug: "ford", model_slug: "focus" },
    ]);
  });

  it("searchSlugged sort:price_desc slugs and orders rows by price descending", async () => {
    const rows = await svc.searchSlugged(D1 as never, { sort: "price_desc", limit: 10, offset: 0 });
    expect(rows).toHaveLength(2);
    expect(rows[0].brand.slug).toBe("ford");
    expect(rows[0].model.slug).toBe("focus");
    expect(rows[0].current_price).toBe(135000);
    expect(rows[1].brand.slug).toBe("ford");
    expect(rows[1].model.slug).toBe("fiesta");
    expect(rows[1].current_price).toBe(90000);
  });

  it("searchSlugged drops a priced row whose model has no model_years entry for that year (data drift)", async () => {
    const driftD1 = makeTestD1(schema, (s: ReturnType<typeof makeTestD1>["_sqlite"]) => {
      seed(s);
      s.exec(`
        INSERT INTO models (brand_code, code, name) VALUES (3, 300, 'DropMe');
        INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
          (3, 300, 2020, 202405, '2024-05-01', '2024-06-01', 999999);
      `);
      // Deliberately no model_years row for (2020, 3, 300): listModels() excludes model 300,
      // so searchSlugged's slug lookup fails for that row and it must be silently dropped
      // rather than emitted with an unresolvable slug.
    }) as unknown as ReturnType<typeof makeTestD1>;

    const rows = await svc.searchSlugged(driftD1 as never, { sort: "price_desc", limit: 10, offset: 0 });
    // DropMe (300, price 999999) would sort first if not dropped; only Focus/Fiesta remain.
    expect(rows.map((r) => r.model.code)).toEqual([143, 200]);
  });

  it("getYearsList returns the years present at the latest period", async () => {
    expect(await svc.getYearsList(D1 as never)).toEqual([2020]);
  });

  it("getModelsSlugged returns slugged models for a brand", async () => {
    expect(await svc.getModelsSlugged(D1 as never, 2020, "ford")).toEqual([
      { code: 200, name: "Fiesta", slug: "fiesta" },
      { code: 143, name: "Focus", slug: "focus" },
    ]);
  });

  it("getPriceHistoryBySlug returns the full monthly history for a slug", async () => {
    expect(await svc.getPriceHistoryBySlug(D1 as never, 2020, "ford", "focus")).toEqual([
      { period: "2024-01-01", price: 100000, valid_from: "2024-01-01", valid_to: "2024-02-01" },
      { period: "2024-05-01", price: 135000, valid_from: "2024-05-01", valid_to: "2024-06-01" },
    ]);
  });

  it("getYearSummaryOut aggregates min/max price and counts at the latest period", async () => {
    expect(await svc.getYearSummaryOut(D1 as never, 2020)).toEqual({
      min_price: 90000, max_price: 135000, brand_count: 1, model_count: 2,
      valid_from: "2024-05-01", valid_to: "2024-06-01",
    });
  });

  it("getBrandSummaryOut lists slugged models with price for a brand", async () => {
    expect(await svc.getBrandSummaryOut(D1 as never, 2020, "ford")).toEqual({
      models: [
        { code: 200, name: "Fiesta", slug: "fiesta", price: 90000 },
        { code: 143, name: "Focus", slug: "focus", price: 135000 },
      ],
      valid_from: "2024-05-01", valid_to: "2024-06-01", years: [2020],
    });
  });

  it("searchAgeModelsSlugged: slug'lu satırlar, link yılı to_year", async () => {
    const ageD1 = makeTestD1(schema, seedAge) as unknown as ReturnType<typeof makeTestD1>;
    const rows = await svc.searchAgeModelsSlugged(ageD1 as never, { n: 1, sort: "age_drop_min", metric: "oran", limit: 10, offset: 0 });
    const r = rows.find((x) => x.model.code === 143)!;
    expect(r.brand.slug).toBe("ford");
    expect(r.to_year).toBe(2026);
    expect(r.drop_amount).toBe(-200000);
  });

  it("searchAgeBrandsSlugged: <3 çiftli markalar elenir", async () => {
    const ageD1 = makeTestD1(schema, seedAge) as unknown as ReturnType<typeof makeTestD1>;
    const rows = await svc.searchAgeBrandsSlugged(ageD1 as never, { n: 1, sort: "age_drop_max", metric: "oran", limit: 10, offset: 0 });
    expect(rows).toEqual([]); // Ford has only 2 pairs (Focus + Fiesta) here, <3 → filtered out
  });

  it("searchAgeBrandsSlugged: ≥3 çiftli markada medyan (Ford: Focus -0.2, Fiesta -0.1, Kuga(151) -0.25)", async () => {
    const ageD1 = makeTestD1(schema, seedAge3) as unknown as ReturnType<typeof makeTestD1>;
    const rows = await svc.searchAgeBrandsSlugged(ageD1 as never, { n: 1, sort: "age_drop_max", metric: "oran", limit: 10, offset: 0 });
    expect(rows).toHaveLength(1);
    const ford = rows[0];
    expect(ford.brand.slug).toBe("ford");
    expect(ford.model_count).toBe(3);
    expect(ford.max_to_year).toBe(2026);
    // drop_ratio: ratios sorted asc [-0.25 (Kuga), -0.2 (Focus), -0.1 (Fiesta)] → median (n=3, middle) = -0.2
    expect(ford.drop_ratio).toBe(-0.2);
    // drop_amount: amounts sorted asc [-250000 (Kuga), -200000 (Focus), -20000 (Fiesta)] → median = -200000
    expect(ford.drop_amount).toBe(-200000);
  });
});
