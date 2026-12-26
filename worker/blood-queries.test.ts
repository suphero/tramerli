// @vitest-environment node
// Gerçek WASM'ın D1'e gönderdiği ifadeleri yakalar ve planlarına bakar.
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadBlood, skipRealWasm } from "../test-support/blood-wasm";
import { makeCatalogD1 } from "../test-support/catalog-d1";
import { addBrand, runBlood } from "../test-support/page-parity";

vi.mock("next/font/google", () => ({ IBM_Plex_Sans: () => ({ variable: "font" }) }));
afterEach(() => vi.restoreAllMocks());

type Statement = { sql: string; params: (string | number)[] };

/** İstek boyunca çalışan ifadeler. */
async function statementsOf(d1: ReturnType<typeof makeCatalogD1>, path: string, init?: RequestInit) {
  const statements: Statement[] = [];
  const prepare = d1.prepare.bind(d1);
  vi.spyOn(d1, "prepare").mockImplementation((sql: string) => {
    const native = prepare(sql);
    const bind = native.bind;
    return Object.assign(native, { bind: (...params: Statement["params"]) => (statements.push({ sql, params }), bind(...params)) });
  });
  expect((await runBlood(d1, loadBlood(), path, init))?.status).toBe(200);
  return statements;
}

describe.skipIf(skipRealWasm)("Blood'ın çalıştırdığı sorgular", () => {
  it.each([
    ["araç sayfası", "/hesapla/2020/tofas-sahin/igdir-1-6", 4],
    ["yanlış tahminli araç sayfası", "/hesapla/2020/x/a-b", 9],
    ["marka sayfası", "/hesapla/2020/tofas-sahin", 2],
    ["yanlış tahminli marka sayfası", "/hesapla/2020/x", 3],
    ["hesaplama", "/api/calculate", 1],
  ])("%s büyük tabloları index'le arar, taramaz", async (_ad, path, count) => {
    const d1 = makeCatalogD1();
    addBrand(d1, 8, "TOFAŞ ŞAHİN", ["Iğdır 1.6"]);
    addBrand(d1, 9, "★ X", ["A★B"]);
    const body = JSON.stringify({ brand_code: 3, model_code: 520, year: 2020 });
    const statements = await statementsOf(d1, path, path.startsWith("/api") ? { method: "POST", body } : undefined);
    expect(statements).toHaveLength(count);

    const plan = statements.flatMap(({ sql, params }) =>
      (d1._sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as { detail: string }[]).map((row) => row.detail));
    const tables = plan.filter((detail) => /^(SCAN|SEARCH) (insurance_prices|ip|model_years|my|models|m|source_files)\b/.test(detail));
    expect(tables.length).toBeGreaterThan(0);
    // Koşulsuz SEARCH yalnızca MAX(period) içindir: index'in son kaydını okur.
    expect(tables.filter((detail) => !/^SEARCH .*(=\?|USING COVERING INDEX (idx_insurance_prices_period|sqlite_autoindex_source_files_1)$)/.test(detail))).toEqual([]);
  });

  it("marka sayfası medyanları yalnızca index'ten, ada göre listeyi yıl ve markayla arar", async () => {
    const d1 = makeCatalogD1();
    const [, { sql, params }] = await statementsOf(d1, "/hesapla/2020/bmw");
    const plan = (d1._sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as { detail: string }[]).map((row) => row.detail).join("\n");
    expect(plan).toMatch(/SEARCH insurance_prices USING COVERING INDEX idx_ip_period_covering \(period=\? AND brand_code=\?\)/);
    expect(plan).toMatch(/SEARCH ip USING INDEX idx_ip_period_year_brand \(period=\? AND year=\? AND brand_code=\?\)/);
  });
});
