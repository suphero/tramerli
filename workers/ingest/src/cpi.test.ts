import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "../../../test-support/d1-sqlite.mjs";
import { parseEVDS, upsertCpi, EVDS_FIELD } from "./cpi";

describe("parseEVDS", () => {
  it("maps Tarih YYYY-M to period and skips nulls, sorted ascending", () => {
    const body = JSON.stringify({ items: [
      { Tarih: "2026-1", [EVDS_FIELD]: "3683.83" },
      { Tarih: "2025-12", [EVDS_FIELD]: "3600.00" },
      { Tarih: "2026-2", [EVDS_FIELD]: null },
    ] });
    expect(parseEVDS(body, EVDS_FIELD)).toEqual([
      { period: 202512, idx: 3600 },
      { period: 202601, idx: 3683.83 },
    ]);
  });
});

describe("upsertCpi", () => {
  const schema = readFileSync(path.resolve(__dirname, "../../../d1/migrations/0001_init.sql"), "utf8");
  let D1: ReturnType<typeof makeTestD1>;
  beforeEach(() => { D1 = makeTestD1(schema); });
  it("inserts new periods but never overwrites an existing one", async () => {
    await upsertCpi(D1 as never, [{ period: 202601, idx: 3683.83 }]);
    // second run: same period with a different idx (must be IGNORED) + a genuinely new period (must be ADDED)
    await upsertCpi(D1 as never, [{ period: 202601, idx: 3700 }, { period: 202602, idx: 3750 }]);
    const s = (D1 as never as { _sqlite: import("better-sqlite3").Database })._sqlite;
    expect(s.prepare("SELECT period, idx FROM cpi_index ORDER BY period").all()).toEqual([
      { period: 202601, idx: 3683.83 }, // preserved, not overwritten
      { period: 202602, idx: 3750 },    // new period added
    ]);
  });
});
