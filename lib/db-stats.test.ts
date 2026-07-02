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
