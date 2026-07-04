// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";

const schema = ["0001_init.sql", "0002_idx_ip_period_year.sql", "0003_vehicle_stats.sql", "0004_idx_ip_period_covering.sql", "0005_province_stats.sql", "0006_brand_stats.sql", "0007_brand_stats_names.sql"]
  .map((f) => readFileSync(path.resolve(__dirname, "../../d1/migrations/", f), "utf8"))
  .join("\n");
function seed(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  // Two model years (2012, 2026) sharing the same latest price period, so
  // both surface from listYears() in one query — 2005 is deliberately absent.
  s.exec(`
    INSERT INTO years (year) VALUES (2012), (2026);
    INSERT INTO brands (code, name) VALUES (3, 'Ford');
    INSERT INTO brand_years (year, brand_code) VALUES (2012, 3), (2026, 3);
    INSERT INTO models (brand_code, code, name) VALUES (3, 143, 'Focus');
    INSERT INTO model_years (year, brand_code, model_code) VALUES (2012, 3, 143), (2026, 3, 143);
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (3, 143, 2012, 202401, '2024-01-01', '2024-02-01', 100000),
      (3, 143, 2026, 202401, '2024-01-01', '2024-02-01', 200000);
  `);
}

// getDb() (lib/d1.ts) resolves the D1 binding from the OpenNext Cloudflare
// context, unavailable under vitest, so mock the module: `testDb` set (via
// makeTestD1) simulates real data; left undefined simulates D1 being
// unavailable (the analogue of the old "backend unreachable" fetch-reject case).
let testDb: ReturnType<typeof makeTestD1> | undefined;
vi.mock("@/lib/d1", () => ({
  getDb: () => {
    if (!testDb) throw new Error("D1 unavailable (test)");
    return testDb;
  },
}));
beforeEach(() => { testDb = undefined; });

describe("hesapla sitemap shards", () => {
  it("generateSitemaps emits one shard id per real catalog year (sorted, no phantom years)", async () => {
    testDb = makeTestD1(schema, seed) as unknown as ReturnType<typeof makeTestD1>;
    const { generateSitemaps } = await import("@/app/hesapla/sitemap");
    expect(await generateSitemaps()).toEqual([{ id: 2012 }, { id: 2026 }]);
  });

  it("generateSitemaps emits no shards when D1 is unavailable", async () => {
    const { generateSitemaps } = await import("@/app/hesapla/sitemap");
    expect(await generateSitemaps()).toEqual([]);
  });

  it("shard entries carry lastModified from the year's latest data window", async () => {
    testDb = makeTestD1(schema, seed) as unknown as ReturnType<typeof makeTestD1>;
    const { default: sitemap } = await import("@/app/hesapla/sitemap");
    const entries = await sitemap({ id: Promise.resolve("2012") });
    // hub + brand hub + leaf — every entry gets the data-freshness stamp
    expect(entries.length).toBeGreaterThanOrEqual(3);
    for (const e of entries) expect(e.lastModified).toBe("2024-01-01");
  });

  it("shard entries omit lastModified when the year has no summary", async () => {
    testDb = makeTestD1(schema, seed) as unknown as ReturnType<typeof makeTestD1>;
    const { default: sitemap } = await import("@/app/hesapla/sitemap");
    const entries = await sitemap({ id: Promise.resolve("2005") }); // year absent from data
    expect(entries.length).toBeGreaterThanOrEqual(1); // year hub is always emitted
    for (const e of entries) expect(e.lastModified).toBeUndefined();
  });
});
