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

type Statement = { sql: string; params: Value[] };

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

/** Boşlukları sadeleşmiş, son dönemi alt sorgu olan ifade. */
function toBlood({ sql, params }: Statement): Statement {
  const parts = sql.replace(/\s+/g, " ").split("?");
  return {
    sql: parts.reduce((out, part, i) => out + (params[i - 1] === LATEST ? LATEST_SQL : "?") + part),
    params: params.filter((value) => value !== LATEST),
  };
}

/** `SELECT sütunlar FROM … ORDER BY sıra`nın satırlarını aynı sırayla tek bir JSON metni yapan alt sorgu. */
function list(sql: string) {
  const [, columns, from, order] = sql.match(/^SELECT (.+?) FROM (.+) ORDER BY (.+)$/)!;
  return `(SELECT json_group_array(json_array(${columns}) ORDER BY ${order}) FROM ${from})`;
}

function replaced(text: string, from: string, to: string) {
  if (text.split(from).length !== 2) throw new Error(`db.ts değişmiş, "${from}" bir kez geçmiyor: ${text}`);
  return text.replace(from, () => to);
}

/** Yalnızca kullanılan sütunlar. db.ts'teki `period`, `valid_from`'a verilen addır ve sıralamayı da o belirler. */
const history = ({ sql, params }: Statement) => ({
  sql: replaced(
    replaced(sql, "valid_from AS period, price, valid_from AS validFrom, valid_to AS validTo", "price, valid_from, valid_to, period"),
    "ORDER BY period ASC", "ORDER BY valid_from ASC",
  ),
  params,
});

const ofVehicle = (sql: string) =>
  sql.replace("brand_code = ?", "brand_code = v.brand").replace("model_code = ?", "model_code = v.model").replace("year = ?", "year = v.year");

const oneList = ({ sql, params }: Statement) => ({ sql: `SELECT ${list(sql)} AS list`, params });

type Row = Record<string, Value>;
const names = ({ code, name }: Row) => [code, name];
const month = ({ price, validFrom, validTo }: Row) => [price, validFrom, validTo];
const yearPrice = ({ year, price }: Row) => [year, price];

type Query = {
  /** Blood sorgusunun yerine geçtiği db.ts sorguları. */
  from: ((d: D1) => Promise<unknown>)[];
  /** Onlardan Blood ifadesini kurar. */
  build: (...statements: Statement[]) => Statement;
  /** Her birinin satırından, Blood listesindeki satırın ilk sütunları. */
  columns: ((row: Row) => Value[])[];
};

/** Anahtar, Blood'daki çağrıdır. */
const queries: Record<string, Query> = {
  "brands(2020)": { from: [(d) => db.listBrands(d, 2020)], build: (brands) => oneList(brands), columns: [names] },
  "models(2020, .Code(3))": { from: [(d) => db.listModels(d, 2020, 3)], build: (models) => oneList(models), columns: [names] },
  "price_history(3, 520, 2020)": {
    from: [(d) => db.priceHistory(d, 3, 520, 2020)],
    build: (prices) => oneList(history(prices)),
    columns: [month],
  },
  "vehicle(2020, .Code(3), .Code(520))": {
    from: [(d) => db.priceHistory(d, 3, 520, 2020), (d) => db.modelPricesByYear(d, 3, 520)],
    build: (prices, years) => ({
      sql: "WITH q AS (SELECT ? AS brand, ? AS year), v AS MATERIALIZED (SELECT brand, year, ? AS model FROM q) SELECT brand, model, "
        + `${list(ofVehicle(history(prices).sql))} AS history, `
        + `${list(ofVehicle(years.sql))} AS years FROM v`,
      params: [3, 2020, 520],
    }),
    columns: [month, yearPrice],
  },
};

const rowsOf = (d1: ReturnType<typeof makeCatalogD1>, { sql, params }: Statement) => d1._sqlite.prepare(sql).all(...params) as Row[];
/** Tabloların nasıl okunduğu; sıralama adımlarının adı toplu işlevde başkadır. */
const planOf = (d1: ReturnType<typeof makeCatalogD1>, { sql, params }: Statement) =>
  (d1._sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as { detail: string }[])
    .map((row) => row.detail).filter((detail) => /^(SCAN|SEARCH)/.test(detail));

async function built(name: string, d1: ReturnType<typeof makeCatalogD1>) {
  const ts: Statement[] = [];
  for (const run of queries[name].from) ts.push(await captured(run, d1));
  return { ts, blood: queries[name].build(...ts.map(toBlood)) };
}

describe("Blood sorguları", () => {
  it.each(Object.keys(queries))("%s db.ts ile aynı satırları aynı index'lerle okur", async (name) => {
    const d1 = makeCatalogD1();
    // En eski dönem, ama en geç başlayan aylardan biri: sıra döneme göre değildir.
    addPrice(d1, { brand: 3, model: 520, year: 2020 }, { period: 202603, from: "2026-05-15", to: "2026-05-20", price: 7 });
    const { ts, blood } = await built(name, d1);

    const lists = Object.values(rowsOf(d1, blood)[0]).filter((value): value is string => typeof value === "string");
    expect(lists).toHaveLength(ts.length);
    for (const [i, columns] of queries[name].columns.entries()) {
      const expected = rowsOf(d1, ts[i]).map(columns);
      expect(expected.length).toBeGreaterThan(1);
      expect((JSON.parse(lists[i]) as Value[][]).map((row) => row.slice(0, expected[0].length))).toEqual(expected);
      expect(planOf(d1, blood)).toEqual(expect.arrayContaining(planOf(d1, ts[i])));
    }
  });

  it("yarım yazılmış ayı değil, tamamlanmış son ayı kullanır", async () => {
    const d1 = makeCatalogD1();
    const { blood } = await built("brands(2020)", d1);
    const brands = () => JSON.parse(String(rowsOf(d1, blood)[0].list));
    addPrice(d1, { brand: 3, model: 520, year: 2020 }, { period: 202607, from: "2026-07-01", to: "2026-08-01", price: 1 });

    expect(brands()).toEqual([[3, "BMW"], [7, "Citroën"]]);
    d1._sqlite.exec("DELETE FROM source_files");
    expect(brands()).toEqual([[3, "BMW"]]);
    d1._sqlite.exec("DELETE FROM insurance_prices");
    expect(brands()).toEqual([]);
  });

  it("Blood testleri günceldir", async () => {
    const d1 = makeCatalogD1();
    const param = (value: Value) => (typeof value === "number" ? `.Int(${value})` : `.Text(${str(value)})`);
    const tests = [];
    for (const call of Object.keys(queries)) {
      const { sql, params } = (await built(call, d1)).blood;
      tests.push(`test "TS ile eşit: query.${call.split("(")[0]}" {
    let expected = wire.Statement { sql: ${str(sql)}, params: [${params.map(param).join(", ")}] }
    assert query.${call} == expected
}`);
    }
    const fx = toBlood(await captured((d) => db.fxAll(d), d1));
    tests.push(`test "TS ile eşit: query.fx" {
    assert query.fx() == wire.Statement { sql: ${str(fx.sql)}, params: [] }
}`);
    const src = ["// scripts/blood-query.test.ts üretir; elle düzenleme.", ...tests].join("\n\n") + "\n";
    await expect(src).toMatchFileSnapshot("../blood/query_golden_tests.blood");
  });
});
