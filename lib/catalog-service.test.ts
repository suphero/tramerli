import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";
import * as svc from "@/lib/catalog-service";

const schema = readFileSync(path.resolve(__dirname, "../d1/migrations/0001_init.sql"), "utf8");
function seed(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  s.exec(`
    INSERT INTO years (year) VALUES (2020);
    INSERT INTO brands (code, name) VALUES (3, 'Ford');
    INSERT INTO brand_years (year, brand_code) VALUES (2020, 3);
    INSERT INTO models (brand_code, code, name) VALUES (3, 143, 'Focus');
    INSERT INTO model_years (year, brand_code, model_code) VALUES (2020, 3, 143);
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (3, 143, 2020, 202401, '2024-01-01', '2024-02-01', 100000),
      (3, 143, 2020, 202405, '2024-05-01', '2024-06-01', 135000);
  `);
}
let D1: ReturnType<typeof makeTestD1>;
beforeEach(() => { D1 = makeTestD1(schema, seed) as unknown as ReturnType<typeof makeTestD1>; });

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
});
