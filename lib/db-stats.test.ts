import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";
import * as db from "@/lib/db";

const schema =
  readFileSync(path.resolve(__dirname, "../d1/migrations/0001_init.sql"), "utf8") +
  readFileSync(path.resolve(__dirname, "../d1/migrations/0003_vehicle_stats.sql"), "utf8");

function seed(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  s.exec(`
    INSERT INTO vehicle_stats (metric, vehicle_type, period, value) VALUES
      ('yeni_kayit','toplam',202604,182034),
      ('yeni_kayit','toplam',202605,159623),
      ('yeni_kayit','otomobil',202605,90000),
      ('yeni_kayit','motosiklet',202605,50000),
      ('devir','toplam',202605,752150);
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (3, 143, 2024, 202605, '2026-05-01', '2026-06-01', 600000),
      (3, 143, 2025, 202605, '2026-05-01', '2026-06-01', 800000),
      (3, 143, 2026, 202605, '2026-05-01', '2026-06-01', 1000000),
      (3, 200, 2025, 202605, '2026-05-01', '2026-06-01', 400000),
      (3, 143, 2025, 202604, '2026-04-01', '2026-05-01', 790000);
  `);
}

let D1: ReturnType<typeof makeTestD1>;
beforeEach(() => { D1 = makeTestD1(schema, seed); });

describe("vehicle_stats sorguları", () => {
  it("vehicleStatsSeries: metric+type serisi period ASC", async () => {
    const rows = await db.vehicleStatsSeries(D1 as never, "yeni_kayit", "toplam");
    expect(rows).toEqual([{ period: 202604, value: 182034 }, { period: 202605, value: 159623 }]);
  });
  it("vehicleStatsLatestPeriod: metrik için son dönem; yoksa null", async () => {
    expect(await db.vehicleStatsLatestPeriod(D1 as never, "devir")).toBe(202605);
    expect(await db.vehicleStatsLatestPeriod(D1 as never, "yok")).toBeNull();
  });
  it("vehicleStatsBreakdown: dönemin tür kırılımı value DESC", async () => {
    const rows = await db.vehicleStatsBreakdown(D1 as never, "yeni_kayit", 202605);
    expect(rows).toEqual([
      { vehicleType: "toplam", value: 159623 },
      { vehicleType: "otomobil", value: 90000 },
      { vehicleType: "motosiklet", value: 50000 },
    ]);
  });
});

describe("yaş kesiti sorguları", () => {
  it("modelPricesByYear: yalnız en güncel dönem, year ASC", async () => {
    const rows = await db.modelPricesByYear(D1 as never, 3, 143);
    expect(rows).toEqual([
      { year: 2024, price: 600000 },
      { year: 2025, price: 800000 },
      { year: 2026, price: 1000000 },
    ]);
  });
  it("brandPricesByYear: markanın tüm model satırları (kesit)", async () => {
    const rows = await db.brandPricesByYear(D1 as never, 3);
    expect(rows).toContainEqual({ year: 2025, price: 800000 });
    expect(rows).toContainEqual({ year: 2025, price: 400000 });
    expect(rows).not.toContainEqual({ year: 2025, price: 790000 }); // eski dönem dışarıda
  });
});
