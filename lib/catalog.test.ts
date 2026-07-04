// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";
import { getVehicle, getCatalogBrands, getCatalogYears, getBrandStatsSnapshot } from "./catalog";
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

// `getDb()` (lib/d1.ts) resolves the D1 binding from the OpenNext Cloudflare
// context, which doesn't exist under vitest. catalog.ts calls getDb() with no
// args, so we mock the module to return an in-memory better-sqlite3-backed D1
// shim instead — same pattern as lib/catalog-service.test.ts and
// lib/db.test.ts, just injected via the module mock instead of a param.
let testDb: ReturnType<typeof makeTestD1>;
vi.mock("@/lib/d1", () => ({ getDb: () => testDb }));
beforeEach(() => {
  testDb = makeTestD1(schema, seed) as unknown as ReturnType<typeof makeTestD1>;
});

describe("catalog client", () => {
  it("getCatalogBrands returns slugged items from D1", async () => {
    const brands = await getCatalogBrands(2020);
    expect(brands).toEqual([{ code: 3, name: "Ford", slug: "ford" }]);
  });

  it("getCatalogYears returns years from the D1-backed latest period", async () => {
    // getYearsList (lib/catalog-service.ts -> lib/db.ts listYears) returns the years
    // present at the latest priced period; seed only has 2020.
    const years = await getCatalogYears();
    expect(years).toEqual([2020]);
  });

  it("getCatalogYears dedupes, drops non-integers and sorts ascending", async () => {
    // Verify the post-processing logic that cleans getYearsList output:
    // dedupe duplicates, filter non-integers, and sort ascending.
    const spy = vi.spyOn(svc, "getYearsList").mockResolvedValue([2026, 2012, 2026, 2024, 2.5]);
    const years = await getCatalogYears();
    expect(years).toEqual([2012, 2024, 2026]); // 2026 deduped, 2.5 filtered, ascending order
    spy.mockRestore();
  });

  it("getVehicle returns null for an unresolvable slug (no matching brand/model)", async () => {
    expect(await getVehicle(2020, "alfa", "nope")).toBeNull();
  });

  it("getVehicle resolves slugs and returns the vehicle payload", async () => {
    const v = await getVehicle(2020, "ford", "focus");
    expect(v).not.toBeNull();
    expect(v?.current_price).toBe(135000);
    expect(v?.brand).toEqual({ code: 3, name: "Ford", slug: "ford" });
    expect(v?.model).toEqual({ code: 143, name: "Focus", slug: "focus" });
    expect(v?.years).toEqual([2020]);
  });

  it("getBrandStatsSnapshot reads brand_stats via the db layer (cached() passthrough under vitest)", async () => {
    testDb._sqlite.exec(`
      INSERT INTO brand_stats (metric, brand_name, brand_code, period, value) VALUES
        ('kayit_marka', 'Toplam', '_T', 202605, 300), ('kayit_marka', 'BMW', '12640', 202605, 250), ('kayit_marka', 'Diğer', '_O', 202605, 50);
    `);
    const rows = await getBrandStatsSnapshot();
    expect(rows).toEqual([
      { name: "BMW", code: "12640", period: 202605, value: 250 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
      { name: "Toplam", code: "_T", period: 202605, value: 300 },
    ]);
  });

  it("getBrandStatsSnapshot: boş tablo → []", async () => {
    expect(await getBrandStatsSnapshot()).toEqual([]);
  });
});
