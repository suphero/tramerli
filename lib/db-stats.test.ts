// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";
import * as db from "@/lib/db";

const schema = ["0001_init.sql", "0002_idx_ip_period_year.sql", "0003_vehicle_stats.sql", "0004_idx_ip_period_covering.sql", "0005_province_stats.sql", "0006_brand_stats.sql", "0007_brand_stats_names.sql", "0008_model_year_stats.sql"]
  .map((f) => readFileSync(path.resolve(__dirname, "../d1/migrations/", f), "utf8"))
  .join("\n");

function seed(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  s.exec(`
    INSERT INTO vehicle_stats (metric, vehicle_type, period, value) VALUES
      ('yeni_kayit','toplam',202604,182034),
      ('yeni_kayit','toplam',202605,159623),
      ('yeni_kayit','otomobil',202605,90000),
      ('yeni_kayit','motosiklet',202605,50000),
      ('devir','toplam',202605,752150);
    INSERT INTO brands (code, name) VALUES (3, 'Ford');
    INSERT INTO models (brand_code, code, name) VALUES (3, 143, 'Focus'), (3, 200, 'Fiesta');
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (3, 143, 2024, 202605, '2026-05-01', '2026-06-01', 600000),
      (3, 143, 2025, 202605, '2026-05-01', '2026-06-01', 800000),
      (3, 143, 2026, 202605, '2026-05-01', '2026-06-01', 1000000),
      (3, 200, 2025, 202605, '2026-05-01', '2026-06-01', 400000),
      (3, 143, 2025, 202604, '2026-04-01', '2026-05-01', 790000);
    INSERT INTO brands (code, name) VALUES (7, 'ZETA');
    INSERT INTO models (brand_code, code, name) VALUES (7, 700, 'Z1'), (3, 150, 'K1'), (7, 990, 'SIFIRLI');
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (7, 700, 2025, 202605, '2026-05-01', '2026-06-01', 400000),
      (7, 700, 2026, 202605, '2026-05-01', '2026-06-01', 500000),   -- Z1: 1y drop −100k / −%20
      (3, 150, 2023, 202605, '2026-05-01', '2026-06-01', 900000),
      (3, 150, 2024, 202605, '2026-05-01', '2026-06-01', 950000),
      (7, 990, 2025, 202605, '2026-05-01', '2026-06-01', 0),
      (7, 990, 2026, 202605, '2026-05-01', '2026-06-01', 500000);   -- K1: en yeni çift 2024 (2023→2024), −50k/−%5,26...
    INSERT INTO province_stats (metric, province_code, period, value) VALUES
      ('devir', 'TR100', 202603, 1000), ('devir', 'TR100', 202604, 1100), ('devir', 'TR100', 202605, 1200),
      ('devir', 'TR510', 202603, 500),  ('devir', 'TR510', 202604, 550),  ('devir', 'TR510', 202605, 600),
      ('devir', 'TR310', 202603, 300),  ('devir', 'TR310', 202604, 330),  ('devir', 'TR310', 202605, 360);
    INSERT INTO province_stats (metric, province_code, period, value) VALUES
      ('kayit', 'TR100', 202604, 40), ('kayit', 'TR100', 202605, 45),
      ('kayit', 'TR510', 202604, 20), ('kayit', 'TR510', 202605, 22),
      ('kayit', 'TR310', 202604, 10), ('kayit', 'TR310', 202605, 12);
    INSERT INTO province_stats (metric, province_code, period, value) VALUES
      ('park', 'TR100', 202604, 9000), ('park', 'TR100', 202605, 9100),
      ('park', 'TR510', 202604, 4000), ('park', 'TR510', 202605, 4050),
      ('park', 'TR310', 202604, 2000), ('park', 'TR310', 202605, 2050);
    INSERT INTO brand_stats (metric, brand_name, brand_code, period, value) VALUES
      ('kayit_marka', 'Toplam', '_T', 202604, 300), ('kayit_marka', 'BMW', '12640', 202604, 100),
      ('kayit_marka', 'FORD', '16750', 202604, 150), ('kayit_marka', 'Diğer', '_O', 202604, 50),
      ('kayit_marka', 'Toplam', '_T', 202605, 330), ('kayit_marka', 'BMW', '12640', 202605, 120),
      ('kayit_marka', 'FORD', '16750', 202605, 160), ('kayit_marka', 'Diğer', '_O', 202605, 50);
    INSERT INTO model_year_stats (vehicle_type, model_year, period, value) VALUES
      ('otomobil','_T',2025,1000),('otomobil','1983_',2025,100),('otomobil','2024',2025,300),('otomobil','2025',2025,200),
      ('otomobil','_T',2024,900),('otomobil','2024',2024,250),
      ('toplam','_T',2025,2000);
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

describe("model_year_stats sorguları", () => {
  it("modelYearStats: tüm satırları döner (vehicleType alanıyla)", async () => {
    const rows = await db.modelYearStats(D1 as never);
    expect(rows.length).toBe(7);
    expect(rows[0]).toHaveProperty("vehicleType");
    expect(rows.find((r) => r.vehicleType === "otomobil" && r.modelYear === "_T" && r.period === 2025)?.value).toBe(1000);
  });
  it("modelYearLatestPeriod: en güncel veri yılı 2025", async () => {
    expect(await db.modelYearLatestPeriod(D1 as never)).toBe(2025);
  });
  it("modelYearLatestPeriod: veri yoksa null", async () => {
    const empty = makeTestD1(schema);
    expect(await db.modelYearLatestPeriod(empty as never)).toBeNull();
  });
});

describe("brandsForYears", () => {
  it("tek çağrıda yıl→marka haritası, listBrands ile aynı sıra", async () => {
    const map = await db.brandsForYears(D1 as never, [2025, 2026, 2025]);
    expect([...map.keys()].sort()).toEqual([2025, 2026]);
    expect(map.get(2025)).toEqual(await db.listBrands(D1 as never, 2025));
    expect(map.get(2026)).toEqual(await db.listBrands(D1 as never, 2026));
  });
  it("boş yıl listesi → boş harita", async () => {
    expect((await db.brandsForYears(D1 as never, [])).size).toBe(0);
  });
});

describe("p.price guard", () => {
  it("eski yılın fiyatı 0 ise çift üretilmez (sahte −%100 yok)", async () => {
    const rows = await db.searchAgeModels(D1 as never, { n: 1, sort: "age_drop_max", metric: "oran", limit: 50, offset: 0 });
    expect(rows.find((r) => r.model.code === 990)).toBeUndefined();
  });
});

describe("yaş çift sorguları", () => {
  it("searchAgeModels: model başına EN YENİ çift, oran sıralı (min→DESC)", async () => {
    const rows = await db.searchAgeModels(D1 as never, { n: 1, sort: "age_drop_min", metric: "oran", limit: 10, offset: 0 });
    // K1 −%5,26 en az kayıp → ilk; 143 ve Z1 −%20 (isim sırası: GIULIA? seed'de 143 'Focus') → ada göre
    expect(rows[0].model.code).toBe(150);
    expect(rows[0].toYear).toBe(2024);
    expect(rows[0].dropAmount).toBe(-50000);
    const codes = rows.map((r) => r.model.code);
    expect(codes).toContain(143);
    expect(codes).toContain(700);
    // 143 için en yeni çift 2026 olmalı (2025 çifti elenir):
    const r143 = rows.find((r) => r.model.code === 143)!;
    expect(r143.toYear).toBe(2026);
    expect(r143.dropAmount).toBe(-200000);
  });
  it("age_drop_max ters sıralar; tutar metriği miktara göre sıralar", async () => {
    const byAmount = await db.searchAgeModels(D1 as never, { n: 1, sort: "age_drop_max", metric: "tutar", limit: 10, offset: 0 });
    expect(byAmount[0].dropAmount).toBe(-200000); // en büyük mutlak kayıp
  });
  it("n=2 çifti ve eşleşmeyen modeller doğal elenir", async () => {
    const rows = await db.searchAgeModels(D1 as never, { n: 2, sort: "age_drop_min", metric: "oran", limit: 10, offset: 0 });
    // yalnız 143 (2024→2026: −400k/−%40); Z1 ve K1'de 2 yıl arayla çift yok
    expect(rows.map((r) => r.model.code)).toEqual([143]);
    expect(rows[0].dropAmount).toBe(-400000);
  });
  it("allAgePairs limitsiz aynı satırları döner", async () => {
    const all = await db.allAgePairs(D1 as never, 1);
    expect(all.length).toBe(3);
  });
});

describe("province_stats sorguları", () => {
  it("provinceSeries: metric='devir' serisi period ASC", async () => {
    const rows = await db.provinceSeries(D1 as never, "TR100");
    expect(rows).toEqual([
      { period: 202603, value: 1000 },
      { period: 202604, value: 1100 },
      { period: 202605, value: 1200 },
    ]);
  });
  it("provinceSeries: eşleşmeyen il kodu → []", async () => {
    expect(await db.provinceSeries(D1 as never, "TR999")).toEqual([]);
  });
  it("provinceLatestPeriod: son dönem", async () => {
    expect(await db.provinceLatestPeriod(D1 as never)).toBe(202605);
  });
  it("provinceSnapshot: son İKİ dönemin tüm satırları, period DESC + province_code ASC", async () => {
    const rows = await db.provinceSnapshot(D1 as never);
    expect(rows).toEqual([
      { code: "TR100", period: 202605, value: 1200 },
      { code: "TR310", period: 202605, value: 360 },
      { code: "TR510", period: 202605, value: 600 },
      { code: "TR100", period: 202604, value: 1100 },
      { code: "TR310", period: 202604, value: 330 },
      { code: "TR510", period: 202604, value: 550 },
    ]);
  });

  describe("metric parametresi (kayit/park)", () => {
    it("provinceSeries: metric='kayit' serisi period ASC, devir'den bağımsız", async () => {
      const rows = await db.provinceSeries(D1 as never, "TR100", "kayit");
      expect(rows).toEqual([
        { period: 202604, value: 40 },
        { period: 202605, value: 45 },
      ]);
    });
    it("provinceSeries: metric filtresi sızdırmaz — devir sorgusu kayit satırı döndürmez", async () => {
      const devir = await db.provinceSeries(D1 as never, "TR100", "devir");
      const kayit = await db.provinceSeries(D1 as never, "TR100", "kayit");
      // kayit değerleri (40/45) devir sonucunda hiç yok; period sayısı da farklı (3 vs 2).
      expect(devir).toHaveLength(3);
      expect(devir.some((r) => kayit.some((k) => k.value === r.value))).toBe(false);
    });
    it("provinceSeries: metric argümanı verilmezse varsayılan 'devir' — geriye uyumlu", async () => {
      const withDefault = await db.provinceSeries(D1 as never, "TR100");
      const explicit = await db.provinceSeries(D1 as never, "TR100", "devir");
      expect(withDefault).toEqual(explicit);
      expect(withDefault).toEqual([
        { period: 202603, value: 1000 },
        { period: 202604, value: 1100 },
        { period: 202605, value: 1200 },
      ]);
    });
    it("provinceLatestPeriod: metric='park' son dönem", async () => {
      expect(await db.provinceLatestPeriod(D1 as never, "park")).toBe(202605);
    });
    it("provinceLatestPeriod: metric argümanı verilmezse varsayılan 'devir' — geriye uyumlu", async () => {
      expect(await db.provinceLatestPeriod(D1 as never)).toBe(await db.provinceLatestPeriod(D1 as never, "devir"));
    });
    it("provinceSnapshot: metric='park' yalnız park satırlarını döner, kayit sızdırmaz", async () => {
      const rows = await db.provinceSnapshot(D1 as never, "park");
      expect(rows).toEqual([
        { code: "TR100", period: 202605, value: 9100 },
        { code: "TR310", period: 202605, value: 2050 },
        { code: "TR510", period: 202605, value: 4050 },
        { code: "TR100", period: 202604, value: 9000 },
        { code: "TR310", period: 202604, value: 2000 },
        { code: "TR510", period: 202604, value: 4000 },
      ]);
      expect(rows.some((r) => r.value === 40 || r.value === 45)).toBe(false);
    });
    it("provinceSnapshot: metric argümanı verilmezse varsayılan 'devir' — geriye uyumlu", async () => {
      const withDefault = await db.provinceSnapshot(D1 as never);
      const explicit = await db.provinceSnapshot(D1 as never, "devir");
      expect(withDefault).toEqual(explicit);
    });
  });

  describe("tek dönem varken", () => {
    let single: ReturnType<typeof makeTestD1>;
    beforeEach(() => {
      single = makeTestD1(schema, (s: ReturnType<typeof makeTestD1>["_sqlite"]) => {
        s.exec(`
          INSERT INTO province_stats (metric, province_code, period, value) VALUES
            ('devir', 'TR100', 202605, 100),
            ('devir', 'TR510', 202605, 50),
            ('devir', 'TR310', 202605, 30);
        `);
      });
    });
    it("provinceSnapshot: yalnız o dönemin satırları döner", async () => {
      const rows = await db.provinceSnapshot(single as never);
      expect(rows).toEqual([
        { code: "TR100", period: 202605, value: 100 },
        { code: "TR310", period: 202605, value: 30 },
        { code: "TR510", period: 202605, value: 50 },
      ]);
    });
  });

  describe("boş province_stats tablosu", () => {
    let empty: ReturnType<typeof makeTestD1>;
    beforeEach(() => { empty = makeTestD1(schema); });
    it("provinceSeries → []", async () => {
      expect(await db.provinceSeries(empty as never, "TR100")).toEqual([]);
    });
    it("provinceSnapshot → []", async () => {
      expect(await db.provinceSnapshot(empty as never)).toEqual([]);
    });
    it("provinceLatestPeriod → null", async () => {
      expect(await db.provinceLatestPeriod(empty as never)).toBeNull();
    });
  });
});

describe("brand_stats sorguları", () => {
  it("brandStatsSnapshot: son İKİ dönemin tüm satırları, period DESC + brand_name ASC", async () => {
    const rows = await db.brandStatsSnapshot(D1 as never);
    expect(rows).toEqual([
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
      { name: "FORD", code: "16750", period: 202605, value: 160 },
      { name: "Toplam", code: "_T", period: 202605, value: 330 },
      { name: "BMW", code: "12640", period: 202604, value: 100 },
      { name: "Diğer", code: "_O", period: 202604, value: 50 },
      { name: "FORD", code: "16750", period: 202604, value: 150 },
      { name: "Toplam", code: "_T", period: 202604, value: 300 },
    ]);
  });

  describe("tek dönem varken", () => {
    let single: ReturnType<typeof makeTestD1>;
    beforeEach(() => {
      single = makeTestD1(schema, (s: ReturnType<typeof makeTestD1>["_sqlite"]) => {
        s.exec(`
          INSERT INTO brand_stats (metric, brand_name, brand_code, period, value) VALUES
            ('kayit_marka', 'Toplam', '_T', 202605, 90),
            ('kayit_marka', 'BMW', '12640', 202605, 60),
            ('kayit_marka', 'Diğer', '_O', 202605, 30);
        `);
      });
    });
    it("brandStatsSnapshot: yalnız o dönemin satırları döner", async () => {
      const rows = await db.brandStatsSnapshot(single as never);
      expect(rows).toEqual([
        { name: "BMW", code: "12640", period: 202605, value: 60 },
        { name: "Diğer", code: "_O", period: 202605, value: 30 },
        { name: "Toplam", code: "_T", period: 202605, value: 90 },
      ]);
    });
  });

  describe("boş brand_stats tablosu", () => {
    let empty: ReturnType<typeof makeTestD1>;
    beforeEach(() => { empty = makeTestD1(schema); });
    it("brandStatsSnapshot → []", async () => {
      expect(await db.brandStatsSnapshot(empty as never)).toEqual([]);
    });
  });
});
