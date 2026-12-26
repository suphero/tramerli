// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";
import * as db from "@/lib/db";

const schema = ["0001_init.sql", "0002_idx_ip_period_year.sql", "0003_vehicle_stats.sql", "0004_idx_ip_period_covering.sql", "0005_province_stats.sql", "0006_brand_stats.sql", "0007_brand_stats_names.sql", "0009_fx_index.sql"]
  .map((f) => readFileSync(path.resolve(__dirname, "../d1/migrations/", f), "utf8"))
  .join("\n");

// Seed: brand 3 "Ford"; models 143 "Focus", 200 "Fiesta"; year 2020;
// prices at periods 202401 (older) and 202405 (latest). CPI at both.
//
// NOTE (deviation from task-3-brief.md Step 3, flagged in p2-task-3-report.md):
// searchVehicles' retention_* path anchors its 12-month window at pStart = pEnd - 100
// (YYYYMM arithmetic: exactly one calendar year before pEnd), per store.go's
// SearchVehicles godoc ("12-month value change") and its own `pStart := pEnd - 100`.
// With pEnd = 202405, pStart = 202305 — a period the brief's original fixture never
// seeded, so the retention join/CPI lookup found nothing and the retention test failed
// against a byte-for-byte faithful port. Added the 202305 anchor row below (mirroring
// the existing 202401 "older" Focus price/CPI) so the window has data; every
// brief-given assertion below is unchanged.
function seed(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  s.exec(`
    INSERT INTO years (year) VALUES (2020);
    INSERT INTO brands (code, name) VALUES (3, 'Ford');
    INSERT INTO brand_years (year, brand_code) VALUES (2020, 3);
    INSERT INTO models (brand_code, code, name) VALUES (3, 143, 'Focus'), (3, 200, 'Fiesta');
    INSERT INTO model_years (year, brand_code, model_code) VALUES (2020, 3, 143), (2020, 3, 200);
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (3, 143, 2020, 202305, '2023-05-01', '2023-06-01', 100000),
      (3, 143, 2020, 202401, '2024-01-01', '2024-02-01', 100000),
      (3, 143, 2020, 202405, '2024-05-01', '2024-06-01', 135000),
      (3, 200, 2020, 202405, '2024-05-01', '2024-06-01', 90000);
    INSERT INTO cpi_index (period, idx) VALUES (202305, 1000.0), (202401, 1000.0), (202405, 1350.0);
    INSERT INTO fx_index (period, usd) VALUES (202305, 20.0), (202401, 20.0), (202405, 30.0);
  `);
}

let D1: ReturnType<typeof makeTestD1>;
beforeEach(() => { D1 = makeTestD1(schema, seed) as unknown as ReturnType<typeof makeTestD1>; });

describe("lib/db raw queries", () => {
  it("listYears returns years at the latest period, desc", async () => {
    expect(await db.listYears(D1 as never)).toEqual([2020]);
  });
  it("listBrands returns brands at latest period for a year", async () => {
    expect(await db.listBrands(D1 as never, 2020)).toEqual([{ code: 3, name: "Ford" }]);
  });
  it("listModels returns a brand's models for a year, by name", async () => {
    expect(await db.listModels(D1 as never, 2020, 3)).toEqual([
      { code: 200, name: "Fiesta" }, { code: 143, name: "Focus" },
    ]);
  });
  it("currentPrice picks the newest period with its window", async () => {
    expect(await db.currentPrice(D1 as never, 3, 143, 2020)).toEqual({
      price: 135000, validFrom: "2024-05-01", validTo: "2024-06-01",
    });
  });
  it("priceAt uses the half-open window", async () => {
    expect(await db.priceAt(D1 as never, 3, 143, 2020, "2024-01-15")).toBe(100000);
    expect(await db.priceAt(D1 as never, 3, 143, 2020, "2024-05-01")).toBe(135000);
    expect(await db.priceAt(D1 as never, 3, 143, 2020, "2023-12-31")).toBeNull();
  });
  it("searchVehicles retention_desc computes nominal & real change", async () => {
    const rows = await db.searchVehicles(D1 as never, { sort: "retention_desc", limit: 10, offset: 0 });
    const focus = rows.find((r) => r.model.code === 143)!;
    // nominal 135000/100000 - 1 = +0.35 ; real = 1.35*(1000/1350) - 1 = 0
    expect(focus.nominalChange).toBeCloseTo(0.35, 10);
    expect(focus.realChange).toBeCloseTo(0, 10);
    expect(focus.startPrice).toBe(100000);
  });
  it("retention usd basis: reel değişimi USD çarpanıyla hesaplar, sıra korunur", async () => {
    // Focus: price 100000→135000 (ratio 1.35). usd 20→30 → USD change = 1.35*(20/30)-1 = -0.10
    const rows = await db.searchVehicles(D1 as never, { sort: "retention_desc", basis: "usd", limit: 25, offset: 0 });
    const focus = rows.find((r) => r.model.name === "Focus")!;
    expect(focus.realChange).toBeCloseTo(-0.10, 6);   // USD bazında değişim
    expect(focus.nominalChange).toBeCloseTo(0.35, 6);  // nominal ₺ değişmez
    // enflasyon (cpi 1000→1350): 1.35*(1000/1350)-1 = 0 → USD ile enflasyon FARKLI yüzde, AYNI sıra
    const infl = await db.searchVehicles(D1 as never, { sort: "retention_desc", basis: "enflasyon", limit: 25, offset: 0 });
    expect(infl.map((r) => r.model.name)).toEqual(rows.map((r) => r.model.name));
  });
  it("fx yoksa usd basis boş döner (fail-soft)", async () => {
    await D1.prepare("DELETE FROM fx_index").run();
    const rows = await db.searchVehicles(D1 as never, { sort: "retention_desc", basis: "usd", limit: 25, offset: 0 });
    expect(rows).toEqual([]);
  });
  it("fxAll tüm fx_index satırlarını period ASC döndürür", async () => {
    const all = await db.fxAll(D1 as never);
    expect(all).toEqual([
      { period: 202305, usd: 20.0 }, { period: 202401, usd: 20.0 }, { period: 202405, usd: 30.0 },
    ]);
  });
});

// D1 okunan satır başına faturalanır: bu sıcak sorgular dönemin/yılın tamamını taramamalı.
describe("query plans stay selective", () => {
  async function plansOf(run: (d: never) => Promise<unknown>): Promise<string> {
    const sqls: string[] = [];
    const spy = { ...D1, prepare: (sql: string) => { sqls.push(sql); return D1.prepare(sql); } };
    await run(spy as never);
    const sql = sqls.at(-1)!;
    const args = Array.from({ length: sql.split("?").length - 1 }, () => 1);
    const rows = D1._sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...args) as { detail: string }[];
    return rows.map((r) => r.detail).join("\n");
  }
  it("listBrands seeks insurance_prices by period + year + brand", async () => {
    expect(await plansOf((d) => db.listBrands(d, 2020)))
      .toMatch(/idx_ip_period_year_brand \(period=\? AND year=\? AND brand_code=\?\)/);
  });
  it("brandYears and brandPricesByYear seek by period + brand", async () => {
    const seek = /idx_ip_period_covering \(period=\? AND brand_code=\?\)/;
    expect(await plansOf((d) => db.brandYears(d, 3))).toMatch(seek);
    expect(await plansOf((d) => db.brandPricesByYear(d, 3))).toMatch(seek);
  });
  it("listBrands hides a brand that has no price in that year at the latest period", async () => {
    D1._sqlite.exec(`INSERT INTO brands (code, name) VALUES (4, 'Audi');
      INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price)
      VALUES (4, 1, 2020, 202401, '2024-01-01', '2024-02-01', 1)`);
    expect(await db.listBrands(D1 as never, 2020)).toEqual([{ code: 3, name: "Ford" }]);
  });
});

// Ingest ayın satırlarını parça parça yazar, source_files kaydını EN SON ekler. Yazım
// sürerken okunan ay yarımdır; yarım marka listesi cache'e girip saatlerce kalıyordu.
describe("ingest sürerken son dönem", () => {
  const partialJune = `
    INSERT INTO source_files (year, month, revision, file_name, row_count) VALUES (2024, 5, 1, '202405R1.xlsx', 2);
    INSERT INTO brands (code, name) VALUES (60, 'Honda');
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (60, 1, 2020, 202405, '2024-05-01', '2024-06-01', 80000),
      (3, 143, 2020, 202406, '2024-06-01', '2024-07-01', 140000);
    INSERT INTO cpi_index (period, idx) VALUES (202406, 1400.0);`;

  it("yarım yazılmış ayı değil, tamamlanmış son ayı kullanır", async () => {
    const raw = makeTestD1(schema);
    seed(raw._sqlite);
    raw._sqlite.exec(partialJune);
    const d1 = raw as unknown as Parameters<typeof db.listBrands>[0];
    expect(await db.latestPricePeriod(d1)).toBe(202405);
    expect(await db.latestCommonPeriod(d1)).toBe(202405);
    expect((await db.listBrands(d1, 2020)).map((b) => b.name)).toEqual(["Ford", "Honda"]);
  });

  it("source_files kaydı yazılınca yeni aya geçer", async () => {
    const raw = makeTestD1(schema);
    seed(raw._sqlite);
    raw._sqlite.exec(partialJune + `
      INSERT INTO source_files (year, month, revision, file_name, row_count) VALUES (2024, 6, 1, '202406R1.xlsx', 1);`);
    const d1 = raw as unknown as Parameters<typeof db.listBrands>[0];
    expect(await db.latestPricePeriod(d1)).toBe(202406);
    expect(await db.latestCommonPeriod(d1)).toBe(202406);
  });
});
