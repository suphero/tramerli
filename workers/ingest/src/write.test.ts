import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "../../../test-support/d1-sqlite.mjs";
import { writeMonth, migratedRevision } from "./write";

const schema = readFileSync(path.resolve(__dirname, "../../../d1/migrations/0001_init.sql"), "utf8");
let D1: ReturnType<typeof makeTestD1>;
beforeEach(() => { D1 = makeTestD1(schema); });

const snap = {
  year: 2026, month: 6, revision: 2, fileName: "202606R2.xlsx",
  records: [
    { brandCode: 3, brandName: "Ford", modelCode: 143, modelName: "Focus", year: 2020, price: 100000 },
    { brandCode: 3, brandName: "Ford", modelCode: 143, modelName: "Focus", year: 2021, price: 120000 },
  ],
};

describe("writeMonth", () => {
  it("writes dims, prices, source_files with derived validity window", async () => {
    const n = await writeMonth(D1 as never, snap);
    expect(n).toBe(2);
    const s = (D1 as never as { _sqlite: import("better-sqlite3").Database })._sqlite;
    const ip = s.prepare("SELECT year, period, valid_from, valid_to, price FROM insurance_prices ORDER BY year").all();
    expect(ip).toEqual([
      { year: 2020, period: 202606, valid_from: "2026-06-01", valid_to: "2026-07-01", price: 100000 },
      { year: 2021, period: 202606, valid_from: "2026-06-01", valid_to: "2026-07-01", price: 120000 },
    ]);
    expect(s.prepare("SELECT revision FROM source_files WHERE year=2026 AND month=6").get()).toEqual({ revision: 2 });
    expect(await migratedRevision(D1 as never, 2026, 6)).toBe(2);
  });

  it("is idempotent — re-running the period replaces rows", async () => {
    await writeMonth(D1 as never, snap);
    await writeMonth(D1 as never, { ...snap, revision: 3 });
    const s = (D1 as never as { _sqlite: import("better-sqlite3").Database })._sqlite;
    expect(s.prepare("SELECT COUNT(*) c FROM insurance_prices WHERE period=202606").get()).toEqual({ c: 2 });
    expect(await migratedRevision(D1 as never, 2026, 6)).toBe(3);
  });

  it("December rolls valid_to to next year", async () => {
    await writeMonth(D1 as never, { ...snap, month: 12, records: [snap.records[0]] });
    const s = (D1 as never as { _sqlite: import("better-sqlite3").Database })._sqlite;
    expect(s.prepare("SELECT valid_from, valid_to FROM insurance_prices").get()).toEqual({ valid_from: "2026-12-01", valid_to: "2027-01-01" });
  });
});
