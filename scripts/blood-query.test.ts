// @vitest-environment node
// blood/query.blood'un SQL'ini lib/db.ts'ten türetir: sorguyu yakalar, bağlanan son dönemi alt
// sorguya çevirir, çıkan SQL'i SQLite'ta dener ve Blood testine yazar. db.ts değişirse bu test,
// Blood geride kalırsa `blood test` kırılır. Yenilemek için:
// npx vitest run scripts/blood-query.test.ts -u
import { describe, expect, it } from "vitest";
import * as db from "@/lib/db";
import { addPrice, makeCatalogD1 } from "../test-support/catalog-d1";
import { str } from "./blood-literal";

type D1 = Parameters<typeof db.fxAll>[0];
type Value = string | number;

const LATEST = 202606;
// latestPricePeriod'un kuralı: yazılması bitmemiş ay sayılmaz. Tablolar boşsa NULL kalır ve hiçbir satır eşleşmez.
const LATEST_SQL =
  "(SELECT COALESCE((SELECT MAX(year * 100 + month) FROM source_files), (SELECT MAX(period) FROM insurance_prices)))";

const queries: Record<string, (d: D1) => Promise<unknown>> = {
  "brands(2020)": (d) => db.listBrands(d, 2020),
  "models(2020, 3)": (d) => db.listModels(d, 2020, 3),
  "priced_models(2020, 3)": (d) => db.brandModelsWithPrice(d, 2020, 3),
  "brand_prices(3)": (d) => db.brandPricesByYear(d, 3),
  "current_price(3, 520, 2020)": (d) => db.currentPrice(d, 3, 520, 2020),
  "model_years(3, 520)": (d) => db.modelYears(d, 3, 520),
  "price_history(3, 520, 2020)": (d) => db.priceHistory(d, 3, 520, 2020),
  "prices_by_year(3, 520)": (d) => db.modelPricesByYear(d, 3, 520),
  "fx()": (d) => db.fxAll(d),
  'price_at(3, 520, 2020, "2026-05-10")': (d) => db.priceAt(d, 3, 520, 2020, "2026-05-10"),
  "earliest_price(3, 520, 2020)": (d) => db.earliestPrice(d, 3, 520, 2020),
};

/** db.ts'in çalıştırdığı son ifade. */
async function captured(run: (d: D1) => Promise<unknown>, d1: ReturnType<typeof makeCatalogD1>) {
  let last: { sql: string; params: Value[] } | undefined;
  const spy = {
    prepare(sql: string) {
      const statement = (last = { sql, params: [] as Value[] });
      const native = d1.prepare(sql);
      const bind = native.bind;
      return Object.assign(native, { bind: (...params: Value[]) => bind(...(statement.params = params)) });
    },
  };
  await run(spy as unknown as D1);
  return last!;
}

function toBlood({ sql, params }: { sql: string; params: Value[] }) {
  const parts = sql.replace(/\s+/g, " ").split("?");
  return {
    sql: parts.reduce((out, part, i) => out + (params[i - 1] === LATEST ? LATEST_SQL : "?") + part),
    params: params.filter((value) => value !== LATEST),
  };
}

const rowsOf = (d1: ReturnType<typeof makeCatalogD1>, { sql, params }: { sql: string; params: Value[] }) =>
  d1._sqlite.prepare(sql).all(...params);
const planOf = (d1: ReturnType<typeof makeCatalogD1>, { sql, params }: { sql: string; params: Value[] }) =>
  (d1._sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as { detail: string }[]).map((row) => row.detail);

describe("Blood sorguları", () => {
  it.each(Object.entries(queries))("%s db.ts ile aynı satırları aynı index'lerle okur", async (_ad, run) => {
    const d1 = makeCatalogD1();
    const ts = await captured(run, d1);
    const blood = toBlood(ts);

    const rows = rowsOf(d1, blood);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows).toEqual(rowsOf(d1, ts));
    expect(planOf(d1, blood)).toEqual(expect.arrayContaining(planOf(d1, ts)));
  });

  it("brands, brand_prices ve prices_by_year index'te arar, dönemi taramaz", async () => {
    const d1 = makeCatalogD1();
    const plan = async (name: string) => planOf(d1, toBlood(await captured(queries[name], d1))).join("\n");

    expect(await plan("brands(2020)")).toMatch(/idx_ip_period_year_brand \(period=\? AND year=\? AND brand_code=\?\)/);
    expect(await plan("brand_prices(3)")).toMatch(/COVERING INDEX idx_ip_period_covering \(period=\? AND brand_code=\?\)/);
    expect(await plan("prices_by_year(3, 520)")).toMatch(/\(period=\? AND brand_code=\? AND model_code=\?\)/);
  });

  it("yarım yazılmış ayı değil, tamamlanmış son ayı kullanır", async () => {
    const d1 = makeCatalogD1();
    const brands = toBlood(await captured(queries["brands(2020)"], d1));
    addPrice(d1, { brand: 3, model: 520, year: 2020 }, { period: 202607, from: "2026-07-01", to: "2026-08-01", price: 1 });

    expect(rowsOf(d1, brands)).toEqual([{ code: 3, name: "BMW" }, { code: 7, name: "Citroën" }]);
    d1._sqlite.exec("DELETE FROM source_files");
    expect(rowsOf(d1, brands)).toEqual([{ code: 3, name: "BMW" }]);
    d1._sqlite.exec("DELETE FROM insurance_prices");
    expect(rowsOf(d1, brands)).toEqual([]);
  });

  it("Blood testleri günceldir", async () => {
    const d1 = makeCatalogD1();
    const param = (value: Value) => (typeof value === "number" ? `.Int(${value})` : `.Text(${str(value)})`);
    const tests = [];
    for (const [call, run] of Object.entries(queries)) {
      const { sql, params } = toBlood(await captured(run, d1));
      tests.push(`test "TS ile eşit: query.${call.split("(")[0]}" {
    let expected = wire.Statement { sql: ${str(sql)}, params: [${params.map(param).join(", ")}] }
    assert query.${call} == expected
}`);
    }
    const src = ["// scripts/blood-query.test.ts üretir; elle düzenleme.", ...tests].join("\n\n") + "\n";
    await expect(src).toMatchFileSnapshot("../blood/query_golden_tests.blood");
  });
});
