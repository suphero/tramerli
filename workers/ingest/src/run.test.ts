import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { makeTestD1 } from "../../../test-support/d1-sqlite.mjs";
import { runIngest } from "./run";

const schema = readFileSync(path.resolve(__dirname, "../../../d1/migrations/0001_init.sql"), "utf8");
let D1: ReturnType<typeof makeTestD1>;
beforeEach(() => {
  D1 = makeTestD1(schema);
  // run.ts's CPI leg calls cpi.ts's fetchCpi(), which issues its own authenticated
  // global fetch() (it needs a `key` header deps.fetchText's plain (url) => string
  // signature can't carry) — it never goes through deps.fetchText. Stub global fetch
  // so that leg stays network-free too; deps.fetchText/fetchBytes below cover the
  // TSB archive/xlsx leg, which *is* routed through the injected deps.
  vi.stubGlobal("fetch", async (url: string) => {
    if (String(url).includes("evds3")) {
      return new Response(JSON.stringify({ items: [{ Tarih: "2026-5", TP_GENENDEKS_T1: "3600" }] }), { status: 200 });
    }
    throw new Error("unexpected real fetch " + url);
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

function workbookBytes(): ArrayBuffer {
  const aoa = [
    ["t", "", "", "", "", ""],
    ["bc", "mc", "b", "m", "2020", ""],
    ["3", "143", "Ford", "Focus", "100.000", ""],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "S");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

describe("runIngest", () => {
  it("writes a new month and CPI; skips a month already at the archive revision", async () => {
    const deps = {
      now: new Date(Date.UTC(2026, 5, 15)), // 2026-06
      base: "https://tsb.org.tr",
      evdsKey: "k",
      months: 1,
      fetchText: async (url: string) => {
        if (url.includes("GetInsuranceDataArchiveFile")) return '"/x/202606R2.xlsx"';
        if (url.includes("evds3")) return JSON.stringify({ items: [{ Tarih: "2026-5", TP_GENENDEKS_T1: "3600" }] });
        throw new Error("unexpected " + url);
      },
      fetchBytes: async () => workbookBytes(),
    };
    const r1 = await runIngest(D1 as never, deps);
    expect(r1.monthsWritten).toBe(1);
    expect(r1.cpiWritten).toBe(1);
    // Second run: same archive revision R2 already recorded → skip the month.
    const r2 = await runIngest(D1 as never, deps);
    expect(r2.monthsWritten).toBe(0);
  });
});
