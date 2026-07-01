# Ingestion Worker + Cutover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the daily GitHub Actions + Go data pipeline with a Cloudflare Cron Trigger Worker that ingests new TSB months and EVDS CPI into D1, then cut over to the all-Cloudflare stack and archive the backend.

**Architecture:** A small standalone Worker (`workers/ingest/`) with a `scheduled` handler and the `DB` binding to the same D1. It ports the pure Go helpers (`dataupdate`, `excel/filename`, `fetchcpi/evds`) to TS, parses the monthly `.xlsx` with SheetJS, and writes each period idempotently (`DELETE period` + chunked upserts). History is **not** re-parsed — it was seeded once in Plan 1; this Worker only handles new/revised months going forward. Then: remote D1 seed, deploy both Workers, smoke, decommission Go API + Postgres, retire compose/Makefile, archive `tramerli-backend`.

**Tech Stack:** Cloudflare Workers (scheduled handler + Cron Triggers), D1, SheetJS (`xlsx`), Vitest 4, better-sqlite3 (test D1 shim).

**This is Plan 3 of 3.** Depends on **Plan 1** (D1 schema + seed scripts, incl. `--remote`) and **Plan 2** (frontend on D1).

## Global Constraints

- The ingest Worker lives in `workers/ingest/` under the frontend repo, with its **own** `wrangler.jsonc`/`package.json`/`tsconfig.json`. Its Worker name is `tramerli-ingest` (distinct from the traffic Worker `tramerli`). It binds the **same** D1 `database_id` as the frontend.
- Idempotent by period: re-running any month must be safe (`DELETE FROM insurance_prices WHERE period=?` then re-insert). Never assume replay order.
- Ported logic must match the Go originals exactly (archive `MonthId = dataMonth + 1`; xlsx layout cols 0..3 + year columns from index 4, header at row index 1, data from row index 2; `parsePrice` strips `.`/`,`/space; EVDS series `TP.GENENDEKS.T1`, field `TP_GENENDEKS_T1`, `Tarih` = `YYYY-M`).
- D1 limits: ≤ 100 bound params per query and bounded batch size — writes are chunked (constants `PRICE_CHUNK`, `BATCH`).
- `EVDS_API_KEY` is a Worker **secret** (`wrangler secret put`), never committed.
- Vitest tests co-located as `*.test.ts`; the worker's vitest reuses the frontend's `test-support/d1-sqlite.mjs` shim via relative import.
- Frequent commits; conventional messages. Cutover steps (Tasks 7–9) are outward-facing/irreversible — each has an explicit confirmation gate.

---

### Task 1: Ingest Worker scaffold

**Files:**
- Create: `workers/ingest/package.json`
- Create: `workers/ingest/wrangler.jsonc`
- Create: `workers/ingest/tsconfig.json`
- Create: `workers/ingest/src/index.ts` (stub scheduled handler)

**Interfaces:**
- Produces: a deployable Worker named `tramerli-ingest` with binding `DB` and a daily cron. Consumed by all later tasks.

- [ ] **Step 1: package.json** — create `workers/ingest/package.json`:

```json
{
  "name": "tramerli-ingest",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "deploy": "wrangler deploy",
    "dev": "wrangler dev --test-scheduled"
  },
  "dependencies": {
    "xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.20250101.0",
    "better-sqlite3": "^11.0.0",
    "typescript": "^5",
    "vitest": "^4.1.9",
    "wrangler": "^4.105.0"
  }
}
```
> SheetJS is distributed from its own CDN tarball (the npm `xlsx` is deprecated/stale). Run `npm install` in `workers/ingest/` after creating this file.

- [ ] **Step 2: wrangler.jsonc** — create `workers/ingest/wrangler.jsonc` (paste the same `database_id` used by the frontend / created in Plan 1 Task 1):

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "tramerli-ingest",
  "main": "src/index.ts",
  "compatibility_date": "2026-06-29",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },
  "triggers": {
    "crons": ["23 5 * * *"]
  },
  "d1_databases": [
    { "binding": "DB", "database_name": "tramerli", "database_id": "PASTE_SAME_DATABASE_ID_AS_FRONTEND" }
  ]
}
```

- [ ] **Step 3: tsconfig.json** — create `workers/ingest/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "types": ["@cloudflare/workers-types"],
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src/**/*.ts"]
}
```

- [ ] **Step 4: stub handler** — create `workers/ingest/src/index.ts`:

```ts
export interface Env {
  DB: D1Database;
  EVDS_API_KEY: string;
}

export default {
  async scheduled(_event: ScheduledController, _env: Env, _ctx: ExecutionContext): Promise<void> {
    // Wired in Task 6.
  },
};
```

- [ ] **Step 5: install + typecheck**

Run: `cd workers/ingest && npm install && npx tsc --noEmit`
Expected: installs (incl. SheetJS from CDN), typecheck passes.

- [ ] **Step 6: Commit**

```bash
git add workers/ingest/package.json workers/ingest/wrangler.jsonc workers/ingest/tsconfig.json workers/ingest/src/index.ts workers/ingest/package-lock.json
git commit -m "feat(ingest): scaffold tramerli-ingest cron worker"
```

---

### Task 2: TSB archive helpers (pure, TDD)

**Files:**
- Create: `workers/ingest/src/tsb.ts`
- Create: `workers/ingest/src/tsb.test.ts`

**Interfaces:**
- Produces: `recentTargets(year, month, n): Target[]`; `parseArchivePath(body): string | null`; `parseFileName(path): FileInfo | null`; `selectLatestRevisions(files): FileInfo[]`; `archiveUrl(base, t)`; types `Target`, `FileInfo`. Consumed by Task 6.

- [ ] **Step 1: Write failing tests** — create `workers/ingest/src/tsb.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { recentTargets, parseArchivePath, parseFileName, selectLatestRevisions } from "./tsb";

describe("recentTargets", () => {
  it("maps MonthId = month + 1 and rolls December to next year", () => {
    const t = recentTargets(2026, 6, 2);
    expect(t[0]).toEqual({ year: 2026, month: 6, queryYear: 2026, queryMonthId: 7 });
    expect(t[1]).toEqual({ year: 2026, month: 5, queryYear: 2026, queryMonthId: 6 });
    expect(recentTargets(2026, 12, 1)[0]).toEqual({ year: 2026, month: 12, queryYear: 2027, queryMonthId: 1 });
  });
});

describe("parseArchivePath", () => {
  it("extracts a quoted path", () => {
    expect(parseArchivePath('"/content/InsuranceExcelFiles/202606R2.xlsx"')).toBe("/content/InsuranceExcelFiles/202606R2.xlsx");
  });
  it("returns null for null/empty", () => {
    expect(parseArchivePath("null")).toBeNull();
    expect(parseArchivePath("")).toBeNull();
    expect(parseArchivePath('""')).toBeNull();
  });
});

describe("parseFileName", () => {
  it("parses YYYYMMR<rev>", () => {
    expect(parseFileName("/x/202411R4.xlsx")).toEqual({ year: 2024, month: 11, revision: 4, path: "/x/202411R4.xlsx" });
  });
  it("rejects a bad month and non-matching names", () => {
    expect(parseFileName("/x/202413R1.xlsx")).toBeNull();
    expect(parseFileName("/x/foo.xlsx")).toBeNull();
  });
});

describe("selectLatestRevisions", () => {
  it("keeps highest revision per (year,month), chronological", () => {
    const out = selectLatestRevisions([
      { year: 2024, month: 5, revision: 1, path: "a" },
      { year: 2024, month: 5, revision: 3, path: "b" },
      { year: 2024, month: 4, revision: 2, path: "c" },
    ]);
    expect(out.map((f) => [f.year, f.month, f.revision])).toEqual([[2024, 4, 2], [2024, 5, 3]]);
  });
});
```

- [ ] **Step 2: Run → FAIL** — `cd workers/ingest && npx vitest run src/tsb.test.ts`.

- [ ] **Step 3: Implement** — create `workers/ingest/src/tsb.ts`:

```ts
// Port of internal/dataupdate + internal/excel/filename. Pure, IO-free.
export type Target = { year: number; month: number; queryYear: number; queryMonthId: number };
export type FileInfo = { year: number; month: number; revision: number; path: string };

export function recentTargets(year: number, month: number, n: number): Target[] {
  const out: Target[] = [];
  let y = year, m = month;
  for (let i = 0; i < n; i++) {
    let qy = y, qm = m + 1;
    if (qm > 12) { qy = y + 1; qm = 1; }
    out.push({ year: y, month: m, queryYear: qy, queryMonthId: qm });
    m -= 1;
    if (m < 1) { m = 12; y -= 1; }
  }
  return out;
}

export function parseArchivePath(body: string): string | null {
  let s = body.trim();
  if (s === "" || s.toLowerCase() === "null") return null;
  s = s.replace(/^"+|"+$/g, "");
  if (s === "" || s.toLowerCase() === "null") return null;
  return s;
}

const FILE_RE = /^(\d{4})(\d{2})R(\d+)$/;
export function parseFileName(path: string): FileInfo | null {
  const base = path.split("/").pop()!.replace(/\.[^.]*$/, "");
  const m = FILE_RE.exec(base);
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), revision = Number(m[3]);
  if (month < 1 || month > 12) return null;
  return { year, month, revision, path };
}

export function selectLatestRevisions(files: FileInfo[]): FileInfo[] {
  const best = new Map<string, FileInfo>();
  for (const f of files) {
    const key = `${f.year}|${f.month}`;
    const cur = best.get(key);
    if (!cur || f.revision > cur.revision) best.set(key, f);
  }
  return [...best.values()].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
}

export function archiveUrl(base: string, t: Target): string {
  return `${base}/InsuranceData/GetInsuranceDataArchiveFile?Year=${t.queryYear}&MonthId=${t.queryMonthId}`;
}
```

- [ ] **Step 4: Run → PASS** — `npx vitest run src/tsb.test.ts`.

- [ ] **Step 5: Commit**

```bash
git add workers/ingest/src/tsb.ts workers/ingest/src/tsb.test.ts
git commit -m "feat(ingest): TSB archive helpers"
```

---

### Task 3: xlsx parser → records (TDD)

**Files:**
- Create: `workers/ingest/src/xlsx.ts`
- Create: `workers/ingest/src/xlsx.test.ts`

**Interfaces:**
- Produces: `parsePrice(s): number`; `recordsFromWorkbook(bytes: ArrayBuffer): VRecord[]`; type `VRecord = { brandCode; brandName; modelCode; modelName; year; price }`. Consumed by Tasks 4, 6.

- [ ] **Step 1: Write failing tests** — create `workers/ingest/src/xlsx.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { parsePrice, recordsFromWorkbook } from "./xlsx";

describe("parsePrice", () => {
  it("strips thousand separators/spaces to whole TRY", () => {
    expect(parsePrice("381.938")).toBe(381938);
    expect(parsePrice("381938")).toBe(381938);
    expect(parsePrice("  1 234 ")).toBe(1234);
    expect(parsePrice("")).toBe(0);
    expect(parsePrice("abc")).toBe(0);
  });
});

describe("recordsFromWorkbook", () => {
  it("reads the TSB layout (header row 2, year cols from index 4, data from row 3)", () => {
    const aoa = [
      ["TSB Kasko Değer Listesi", "", "", "", "", ""],   // row 1 (title, ignored)
      ["Marka Kod", "Model Kod", "Marka", "Model", "2020", "2021"], // row 2 header
      ["3", "143", "Ford", "Focus", "100.000", "0"],     // row 3 data
      ["3", "200", "Ford", "Fiesta", "0", "90.000"],     // row 4 data
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

    const recs = recordsFromWorkbook(buf);
    expect(recs).toEqual([
      { brandCode: 3, brandName: "Ford", modelCode: 143, modelName: "Focus", year: 2020, price: 100000 },
      { brandCode: 3, brandName: "Ford", modelCode: 200, modelName: "Fiesta", year: 2021, price: 90000 },
    ]);
  });
});
```

- [ ] **Step 2: Run → FAIL** — `npx vitest run src/xlsx.test.ts`.

- [ ] **Step 3: Implement** — create `workers/ingest/src/xlsx.ts`:

```ts
// Port of internal/excel/reader.go using SheetJS.
import * as XLSX from "xlsx";

export type VRecord = {
  brandCode: number; brandName: string; modelCode: number; modelName: string; year: number; price: number;
};

const COL_BRAND_CODE = 0, COL_MODEL_CODE = 1, COL_BRAND_NAME = 2, COL_MODEL_NAME = 3, FIRST_YEAR_COL = 4;

export function parsePrice(s: string): number {
  s = (s ?? "").trim();
  if (s === "") return 0;
  s = s.replace(/\./g, "").replace(/,/g, "").replace(/ /g, "");
  const n = Number.parseInt(s, 10);
  return Number.isNaN(n) ? 0 : n;
}

function cell(row: string[], i: number): string {
  return i < row.length ? String(row[i] ?? "").trim() : "";
}
function intCell(row: string[], i: number): number | null {
  const n = Number.parseInt(cell(row, i), 10);
  return Number.isNaN(n) ? null : n;
}

export function recordsFromWorkbook(bytes: ArrayBuffer): VRecord[] {
  const wb = XLSX.read(bytes, { type: "array" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error("xlsx: no sheets");
  const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[sheetName], {
    header: 1, raw: false, defval: "",
  });
  if (rows.length < 3) throw new Error("xlsx: too few rows");

  const header = rows[1];
  const years: number[] = [];
  for (let c = 0; c < header.length; c++) {
    years[c] = c >= FIRST_YEAR_COL ? Number.parseInt(cell(header, c), 10) || 0 : 0;
  }

  const out: VRecord[] = [];
  for (let r = 2; r < rows.length; r++) {
    const row = rows[r];
    if (row.length <= FIRST_YEAR_COL) continue;
    const brandCode = intCell(row, COL_BRAND_CODE);
    const modelCode = intCell(row, COL_MODEL_CODE);
    if (brandCode === null || modelCode === null) continue;
    const brandName = cell(row, COL_BRAND_NAME);
    const modelName = cell(row, COL_MODEL_NAME);
    for (let c = FIRST_YEAR_COL; c < row.length && c < years.length; c++) {
      if (years[c] === 0) continue;
      const price = parsePrice(cell(row, c));
      if (price === 0) continue;
      out.push({ brandCode, brandName, modelCode, modelName, year: years[c], price });
    }
  }
  return out;
}
```

- [ ] **Step 4: Run → PASS** — `npx vitest run src/xlsx.test.ts`.

- [ ] **Step 5: Commit**

```bash
git add workers/ingest/src/xlsx.ts workers/ingest/src/xlsx.test.ts
git commit -m "feat(ingest): xlsx parser (SheetJS) to records"
```

---

### Task 4: Idempotent D1 month writer (TDD)

**Files:**
- Create: `workers/ingest/src/write.ts`
- Create: `workers/ingest/src/write.test.ts`
- Create: `workers/ingest/vitest.config.ts`

**Interfaces:**
- Produces: `writeMonth(db, snapshot): Promise<number>` (returns row count written); `migratedRevision(db, year, month): Promise<number>`; type `Snapshot = { year; month; revision; fileName; records: VRecord[] }`. Consumed by Task 6.

- [ ] **Step 1: vitest config** — create `workers/ingest/vitest.config.ts` (resolve the frontend schema + shim by relative path):

```ts
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { environment: "node", globals: true } });
```

- [ ] **Step 2: Write failing tests** — create `workers/ingest/src/write.test.ts`:

```ts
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
```

- [ ] **Step 3: Run → FAIL** — `npx vitest run src/write.test.ts`.

- [ ] **Step 4: Implement** — create `workers/ingest/src/write.ts`:

```ts
// Idempotent per-period writer. Ports the effect of internal/pipeline RenderSelfContained
// directly against D1 (no SQL text generation). DELETE the period, then chunked upserts.
import type { VRecord } from "./xlsx";

export type Snapshot = { year: number; month: number; revision: number; fileName: string; records: VRecord[] };

const PARAM_LIMIT = 90;      // stay under D1's ~100 bound-params/query
const BATCH = 40;            // statements per db.batch() call

function pad2(n: number): string { return String(n).padStart(2, "0"); }
function pad4(n: number): string { return String(n).padStart(4, "0"); }

async function runChunked(
  db: D1Database, prefix: string, cols: number, rows: unknown[][], onConflict: string
): Promise<void> {
  const perStmt = Math.max(1, Math.floor(PARAM_LIMIT / cols));
  const stmts: D1PreparedStatement[] = [];
  for (let i = 0; i < rows.length; i += perStmt) {
    const chunk = rows.slice(i, i + perStmt);
    const values = chunk.map(() => `(${Array(cols).fill("?").join(",")})`).join(",");
    stmts.push(db.prepare(`${prefix} VALUES ${values} ${onConflict}`).bind(...chunk.flat()));
  }
  for (let i = 0; i < stmts.length; i += BATCH) await db.batch(stmts.slice(i, i + BATCH));
}

export async function migratedRevision(db: D1Database, year: number, month: number): Promise<number> {
  const row = await db.prepare("SELECT COALESCE(MAX(revision),0) AS r FROM source_files WHERE year=? AND month=?")
    .bind(year, month).first<{ r: number }>();
  return Number(row?.r ?? 0);
}

export async function writeMonth(db: D1Database, snap: Snapshot): Promise<number> {
  const period = snap.year * 100 + snap.month;
  const validFrom = `${pad4(snap.year)}-${pad2(snap.month)}-01`;
  const nm = snap.month === 12 ? { y: snap.year + 1, m: 1 } : { y: snap.year, m: snap.month + 1 };
  const validTo = `${pad4(nm.y)}-${pad2(nm.m)}-01`;

  const years = new Set<number>();
  const brands = new Map<number, string>();
  const brandYears = new Set<string>();
  const models = new Map<string, string>();
  const modelYears = new Set<string>();
  const priceMap = new Map<string, VRecord>();
  for (const r of snap.records) {
    if (r.price === 0) continue;
    years.add(r.year);
    if (!brands.has(r.brandCode)) brands.set(r.brandCode, r.brandName);
    brandYears.add(`${r.year}|${r.brandCode}`);
    const mk = `${r.brandCode}|${r.modelCode}`;
    if (!models.has(mk)) models.set(mk, r.modelName);
    modelYears.add(`${r.year}|${r.brandCode}|${r.modelCode}`);
    priceMap.set(`${r.brandCode}|${r.modelCode}|${r.year}`, r); // last price wins
  }

  // Clear the period first (idempotent). Atomic pair.
  await db.batch([
    db.prepare("DELETE FROM insurance_prices WHERE period=?").bind(period),
    db.prepare("DELETE FROM source_files WHERE year=? AND month=?").bind(snap.year, snap.month),
  ]);

  await runChunked(db, "INSERT INTO years (year)", 1,
    [...years].map((y) => [y]), "ON CONFLICT DO NOTHING");
  await runChunked(db, "INSERT INTO brands (code, name)", 2,
    [...brands].map(([c, n]) => [c, n]), "ON CONFLICT (code) DO NOTHING");
  await runChunked(db, "INSERT INTO brand_years (year, brand_code)", 2,
    [...brandYears].map((k) => k.split("|").map(Number)), "ON CONFLICT DO NOTHING");
  await runChunked(db, "INSERT INTO models (brand_code, code, name)", 3,
    [...models].map(([k, name]) => { const [b, c] = k.split("|").map(Number); return [b, c, name]; }), "ON CONFLICT DO NOTHING");
  await runChunked(db, "INSERT INTO model_years (year, brand_code, model_code)", 3,
    [...modelYears].map((k) => k.split("|").map(Number)), "ON CONFLICT DO NOTHING");

  const prices = [...priceMap.values()];
  await runChunked(db, "INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price)", 7,
    prices.map((r) => [r.brandCode, r.modelCode, r.year, period, validFrom, validTo, r.price]), "");

  await db.prepare(
    `INSERT INTO source_files (year, month, revision, file_name, row_count) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (year, month) DO UPDATE SET revision=excluded.revision, file_name=excluded.file_name,
       row_count=excluded.row_count, imported_at=datetime('now')`
  ).bind(snap.year, snap.month, snap.revision, snap.fileName, prices.length).run();

  return prices.length;
}
```
> Recovery note: writes are not one giant transaction (D1 param/batch limits force chunking). A partial failure leaves the period half-written, but the next cron run re-executes the whole period (DELETE + reinsert), self-healing. This matches the Go pipeline's per-period re-runnability.

- [ ] **Step 5: Run → PASS** — `npx vitest run src/write.test.ts`.

- [ ] **Step 6: Commit**

```bash
git add workers/ingest/src/write.ts workers/ingest/src/write.test.ts workers/ingest/vitest.config.ts
git commit -m "feat(ingest): idempotent D1 month writer"
```

---

### Task 5: EVDS CPI fetch/parse/upsert (TDD)

**Files:**
- Create: `workers/ingest/src/cpi.ts`
- Create: `workers/ingest/src/cpi.test.ts`

**Interfaces:**
- Produces: `parseEVDS(json, seriesField): CpiRow[]` (pure); `fetchCpi(key, start, end): Promise<CpiRow[]>`; `upsertCpi(db, rows): Promise<void>`; constants `EVDS_SERIES`, `EVDS_FIELD`; type `CpiRow = { period; idx }`. Consumed by Task 6.

- [ ] **Step 1: Write failing tests** — create `workers/ingest/src/cpi.test.ts`:

```ts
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
  it("inserts then updates the same period", async () => {
    await upsertCpi(D1 as never, [{ period: 202601, idx: 3683.83 }]);
    await upsertCpi(D1 as never, [{ period: 202601, idx: 3700 }]);
    const s = (D1 as never as { _sqlite: import("better-sqlite3").Database })._sqlite;
    expect(s.prepare("SELECT idx FROM cpi_index WHERE period=202601").get()).toEqual({ idx: 3700 });
  });
});
```

- [ ] **Step 2: Run → FAIL** — `npx vitest run src/cpi.test.ts`.

- [ ] **Step 3: Implement** — create `workers/ingest/src/cpi.ts`:

```ts
// Port of cmd/fetchcpi. Genel-TÜFE (2003=100 continuous) from EVDS.
export const EVDS_SERIES = "TP.GENENDEKS.T1";
export const EVDS_FIELD = "TP_GENENDEKS_T1";
export type CpiRow = { period: number; idx: number };

export function parseEVDS(body: string, seriesField: string): CpiRow[] {
  const doc = JSON.parse(body) as { items?: Record<string, unknown>[] };
  const out: CpiRow[] = [];
  for (const it of doc.items ?? []) {
    const raw = it[seriesField];
    if (raw === undefined || raw === null) continue;
    const val = typeof raw === "string" ? raw : typeof raw === "number" ? String(raw) : null;
    if (val === null) continue;
    const idx = Number.parseFloat(val.trim());
    if (Number.isNaN(idx)) continue;
    const tarih = typeof it["Tarih"] === "string" ? (it["Tarih"] as string) : "";
    const parts = tarih.split("-");
    if (parts.length !== 2) continue;
    const y = Number.parseInt(parts[0], 10), m = Number.parseInt(parts[1], 10);
    if (Number.isNaN(y) || Number.isNaN(m) || m < 1 || m > 12) continue;
    out.push({ period: y * 100 + m, idx });
  }
  out.sort((a, b) => a.period - b.period);
  return out;
}

export async function fetchCpi(key: string, startDate: string, endDate: string): Promise<CpiRow[]> {
  const url = `https://evds3.tcmb.gov.tr/igmevdsms-dis/series=${EVDS_SERIES}` +
    `&startDate=${startDate}&endDate=${endDate}&type=json&frequency=5&aggregationTypes=last&formulas=0`;
  const res = await fetch(url, { headers: { key } });
  if (!res.ok) throw new Error(`evds status ${res.status}`);
  return parseEVDS(await res.text(), EVDS_FIELD);
}

export async function upsertCpi(db: D1Database, rows: CpiRow[]): Promise<void> {
  if (rows.length === 0) return;
  const stmts = rows.map((r) =>
    db.prepare("INSERT INTO cpi_index (period, idx) VALUES (?, ?) ON CONFLICT (period) DO UPDATE SET idx=excluded.idx")
      .bind(r.period, r.idx)
  );
  await db.batch(stmts);
}

/** EVDS dd-mm-yyyy for `months` back to today. */
export function evdsDateRange(now: Date, months: number): { start: string; end: string } {
  const fmt = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${d.getUTCFullYear()}`;
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  return { start: fmt(start), end: fmt(now) };
}
```

- [ ] **Step 4: Run → PASS** — `npx vitest run src/cpi.test.ts`.

- [ ] **Step 5: Commit**

```bash
git add workers/ingest/src/cpi.ts workers/ingest/src/cpi.test.ts
git commit -m "feat(ingest): EVDS CPI fetch/parse/upsert"
```

---

### Task 6: Scheduled handler orchestration

**Files:**
- Modify: `workers/ingest/src/index.ts`
- Create: `workers/ingest/src/run.ts`
- Create: `workers/ingest/src/run.test.ts`

**Interfaces:**
- Produces: `runIngest(db, deps): Promise<{ monthsWritten; cpiWritten }>` where `deps = { now, base, evdsKey, fetchText, fetchBytes, months }` (injected for testing). `index.ts` `scheduled` calls it with real `fetch`.

- [ ] **Step 1: Write failing test** — create `workers/ingest/src/run.test.ts` (inject fake fetchers so no network):

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { makeTestD1 } from "../../../test-support/d1-sqlite.mjs";
import { runIngest } from "./run";

const schema = readFileSync(path.resolve(__dirname, "../../../d1/migrations/0001_init.sql"), "utf8");
let D1: ReturnType<typeof makeTestD1>;
beforeEach(() => { D1 = makeTestD1(schema); });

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
```

- [ ] **Step 2: Run → FAIL** — `npx vitest run src/run.test.ts`.

- [ ] **Step 3: Implement** — create `workers/ingest/src/run.ts`:

```ts
import { recentTargets, parseArchivePath, parseFileName, selectLatestRevisions, archiveUrl } from "./tsb";
import { recordsFromWorkbook } from "./xlsx";
import { writeMonth, migratedRevision } from "./write";
import { fetchCpi, upsertCpi, evdsDateRange } from "./cpi";

export type Deps = {
  now: Date;
  base: string;
  evdsKey: string;
  months: number;
  fetchText: (url: string) => Promise<string>;
  fetchBytes: (url: string) => Promise<ArrayBuffer>;
};

export async function runIngest(db: D1Database, deps: Deps): Promise<{ monthsWritten: number; cpiWritten: number }> {
  // --- TSB monthly data ---
  const candidates = recentTargets(deps.now.getUTCFullYear(), deps.now.getUTCMonth() + 1, deps.months + 3);
  const available: { target: (typeof candidates)[number]; file: ReturnType<typeof parseFileName> }[] = [];
  for (const c of candidates) {
    if (available.length >= deps.months) break;
    const body = await deps.fetchText(archiveUrl(deps.base, c));
    const p = parseArchivePath(body);
    if (!p) continue;
    const fi = parseFileName(p);
    if (!fi) continue;
    available.push({ target: c, file: fi });
  }

  let monthsWritten = 0;
  for (const a of selectLatestRevisions(available.map((x) => x.file!))) {
    const migrated = await migratedRevision(db, a.year, a.month);
    if (a.revision <= migrated) continue; // up to date
    const bytes = await deps.fetchBytes(deps.base + a.path);
    const records = recordsFromWorkbook(bytes);
    await writeMonth(db, {
      year: a.year, month: a.month, revision: a.revision,
      fileName: a.path.split("/").pop()!, records,
    });
    monthsWritten++;
  }

  // --- EVDS CPI ---
  let cpiWritten = 0;
  if (deps.evdsKey) {
    const { start, end } = evdsDateRange(deps.now, deps.months + 2);
    const rows = await fetchCpi(deps.evdsKey, start, end);
    await upsertCpi(db, rows);
    cpiWritten = rows.length;
  }

  return { monthsWritten, cpiWritten };
}
```

Then rewrite `workers/ingest/src/index.ts`:

```ts
import { runIngest } from "./run";

export interface Env {
  DB: D1Database;
  EVDS_API_KEY: string;
}

export default {
  async scheduled(event: ScheduledController, env: Env): Promise<void> {
    const result = await runIngest(env.DB, {
      now: new Date(event.scheduledTime),
      base: "https://tsb.org.tr",
      evdsKey: env.EVDS_API_KEY,
      months: 3,
      fetchText: async (url) => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`GET ${url} → ${r.status}`);
        return r.text();
      },
      fetchBytes: async (url) => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`GET ${url} → ${r.status}`);
        return r.arrayBuffer();
      },
    });
    console.log(`ingest: ${result.monthsWritten} month(s), ${result.cpiWritten} CPI row(s)`);
  },
};
```

- [ ] **Step 4: Run → PASS + full worker suite + typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: all worker tests pass, typecheck clean.

- [ ] **Step 5: Commit**

```bash
git add workers/ingest/src/run.ts workers/ingest/src/run.test.ts workers/ingest/src/index.ts
git commit -m "feat(ingest): scheduled orchestration (TSB + CPI → D1)"
```

---

### Task 7: Cutover — remote seed, deploy, smoke  ⚠️ outward-facing

> **Confirmation gate:** This task creates/loads the production D1, deploys both Workers, and takes the app live on D1. Confirm with the user before starting. Keep the Go backend + Postgres running until Step 6 so rollback is trivial (revert the frontend deploy).

> **⚠️ Harden the loader BEFORE the first `--remote` run (Plan 1 final-review carry-overs).** `seed-load.mjs`/`verify-d1.mjs` were only exercised `--local` in Plan 1. Remote D1 is rate-limited and a connection can drop mid-load, so before Step 1:
> - **Make `seed-load.mjs` idempotent/resumable** — it currently has no `ON CONFLICT`, so a re-run after a partial remote load fails with `UNIQUE constraint failed`. Add per-period `DELETE FROM insurance_prices WHERE period=?` before insert (matches the ingestion pattern in Bölüm 3) + `INSERT OR IGNORE` for dimensions, or skip any period file whose remote row-count already matches the manifest, or reset-then-load.
> - **Add an empty-results guard + a one-line diagnostic** in `verify-d1.mjs` (`JSON.parse(out)[0].results[0]` throws cryptically on an empty/malformed remote response; M6/M7).
> - **Widen `verify-d1.mjs` beyond counts**: add a `cpi_index` value check and a `source_files` business-key (year,month,revision) spot check — the latest-period count|sum aggregate never touches those two tables.
> - Then **smoke-test one small period file** end-to-end with `--remote` (load + `verify-d1.mjs --remote`) before loading all 82 — this also surfaces the row-read billing of a 6M-row remote `COUNT(*)` once.
> - Note: seeded `source_files.id`/`imported_at` are regenerated (spec-sanctioned); don't treat seeded `imported_at` as a real import time.

- [ ] **Step 1: Seed the remote D1** — with Postgres still up and migrated (Plan 1 Task 3 Step 1) and the seed built (`node scripts/seed-build.mjs`), load remote and verify:

```bash
node scripts/seed-load.mjs --remote
node scripts/verify-d1.mjs --remote
```
Expected: loader completes; verify prints `PASS — D1 matches Postgres`.

- [ ] **Step 2: Set the ingest Worker secret**

Run: `cd workers/ingest && npx wrangler secret put EVDS_API_KEY`
Paste the key from the container-root `.env`. Expected: secret stored for `tramerli-ingest`.

- [ ] **Step 3: Deploy the ingest Worker and dry-run its schedule**

```bash
cd workers/ingest && npm run deploy
npx wrangler dev --test-scheduled --remote &
curl "http://localhost:8787/__scheduled?cron=23+5+*+*+*"   # triggers scheduled() against remote D1
```
Expected: logs `ingest: N month(s), M CPI row(s)`. Re-run once more; months should now be `0` (idempotent/up-to-date). Stop `wrangler dev`.

- [ ] **Step 4: Deploy the frontend Worker**

Run (from frontend root): `npm run deploy`
Expected: OpenNext build + deploy of Worker `tramerli` succeeds.

- [ ] **Step 5: Production smoke test — server pages AND client interactions**

**5a. Server-rendered / API (curl or browser):** `/`, a real `/hesapla/<year>/<brand>`, a real `/hesapla/<year>/<brand>/<model>`, `GET /api/years`, `GET /api/search?sort=price_desc&limit=25`, a `POST /api/calculate`, `/bul/en-yuksek-degerli-araclar`, and `/sitemap.xml`. Expected: all 200, reading from D1.

**5b. ⚠️ MANDATORY manual browser-interaction smoke (a real browser, not curl).** The Plan 2 review caught a Critical that a curl-only smoke MISSED — client components calling server-only D1 code throw only when the user *interacts*. So a human must, in a real browser:
- On the **landing `/` Hero form** AND on **`/hesapla`**: pick a **year → brand → model** in the selector and hit **compute** → a result must appear (this exercises `VehicleSelect` → `/api/years/…/brands`/`…/models` + `/api/calculate`). If the brand/model dropdown stays empty or errors, the client/server seam regressed.
- On **`/bul/<preset>`**: click **"Daha fazla göster"** → more rows must append (exercises `FinderResults` → `/api/search`).
- Open the browser devtools **Network** tab during the above → confirm the XHRs go to same-origin `/api/*` and return 200 (no calls to the old backend origin, no 500s).

Expected: both server pages and client interactions work, all reading from D1. Confirm (Cloudflare logs / Network tab) **no requests hit the old Go backend**.

- [ ] **Step 6: Decommission the Go backend + Postgres** — after the smoke passes and you're satisfied:
  - Stop/scale down the Go API host and its managed Postgres.
  - Remove the backend deploy trigger from any remaining CI.
  Expected: app stays fully functional on Cloudflare with the backend offline.

(No commit — operational.)

---

### Task 8: Retire compose/Makefile + host-only local dev ⚠️

**Files:**
- Modify/Delete: `../docker-compose.yml`, `../Makefile` (container root)
- Modify: `next.config.ts` (drop the `SKIP_CLOUDFLARE_DEV` guard)
- Modify: `CLAUDE.md` (frontend + container-root), `README.md`

- [ ] **Step 1: Remove the SKIP_CLOUDFLARE_DEV guard**

In `next.config.ts`, make `initOpenNextCloudflareForDev()` run unconditionally (delete the `SKIP_CLOUDFLARE_DEV` branch) so host `next dev` always wires the D1 binding. Run `npx tsc --noEmit`. Expected: passes.

- [ ] **Step 2: Retire compose + Makefile**

Delete `../docker-compose.yml` and `../Makefile` (Postgres/backend/`migrate`/`migrate-build` are gone). Keep the one-time seed scripts under `scripts/` (they only run at a future re-seed and reference the now-archived migrations; harmless to retain).

- [ ] **Step 3: Document host dev**

Update the container-root `CLAUDE.md` and the frontend `CLAUDE.md`: local dev is `npm run dev` on the host (OpenNext dev bindings + local D1 seeded via `node scripts/seed-load.mjs` with a small local dataset, or `npm run preview` against local D1). Remove all compose/Postgres/backend references.

- [ ] **Step 4: Verify local dev works on host**

Run: `npm run dev`
Load `http://localhost:3000/` and one `/hesapla/<year>` page. Expected: renders from the local D1 (no backend, no Postgres, no compose).

- [ ] **Step 5: Commit**

```bash
git add next.config.ts CLAUDE.md README.md
git rm ../docker-compose.yml ../Makefile
git commit -m "chore: retire compose/Makefile; host-only local dev on D1"
```

---

### Task 9: Archive the backend repo ⚠️ outward-facing

> **Confirmation gate:** Confirm with the user before archiving (irreversible-ish; reversible via GitHub un-archive, but signals end-of-life).

- [ ] **Step 1: Final note in the backend repo**

In `tramerli-backend`, commit a short `ARCHIVED.md` (or README banner) stating the repo is archived as of cutover; data + API now live in `tramerli-frontend` (D1 + Next.js Worker) and `tramerli-frontend/workers/ingest` (Cron ingestion). Reference this plan.

- [ ] **Step 2: Archive on GitHub**

Run: `gh repo archive <owner>/tramerli-backend`
Expected: repo becomes read-only/archived. (Confirm the exact `<owner>/repo` with the user first.)

- [ ] **Step 3: Update memory / roadmap**

Note in `tramerli-frontend/ROADMAP.md` that the backend is archived and the stack is all-Cloudflare. (No code.)

---

## Self-Review

**Spec coverage (Bölüm 3 + Bölüm 4 + Bölüm 6 + Bölüm 7):**
- Cron Trigger Worker in `workers/ingest/` → Tasks 1–6 ✓
- TSB month→query mapping (`MonthId=month+1`) + revision-from-D1 → Task 2 + Task 4 (`migratedRevision`) + Task 6 ✓
- xlsx parse (SheetJS) + `SelectLatestRevisions` → Tasks 2, 3 ✓
- Idempotent per-period `DELETE`+chunked upsert → Task 4 ✓
- EVDS CPI + `EVDS_API_KEY` secret → Task 5 + Task 7 Step 2 ✓
- Local dev to host; compose/Makefile retired; `SKIP_CLOUDFLARE_DEV` removed → Task 8 ✓
- Remote seed + parity + deploy + smoke + decommission → Task 7 ✓
- Backend fully archived → Task 9 ✓

**Placeholder scan:** No TBD/TODO. `PASTE_SAME_DATABASE_ID_AS_FRONTEND` (Task 1) and `<owner>/tramerli-backend` (Task 9) are explicit user substitutions with the source stated. Every source file is shown in full.

**Type consistency:** `VRecord` (Task 3) is consumed by `Snapshot`/`writeMonth` (Task 4) and `runIngest` (Task 6). `migratedRevision`/`writeMonth` (Task 4), `fetchCpi`/`upsertCpi`/`evdsDateRange` (Task 5), and `tsb.ts` helpers (Task 2) are all consumed with matching signatures by `run.ts` (Task 6). The D1 test shim (`makeTestD1`) and schema path (`d1/migrations/0001_init.sql`) referenced from `workers/ingest` match Plan 1's file and Plan 2's `test-support/d1-sqlite.mjs`.

**Ordering:** Tasks 1–6 are code (safe, reversible). Tasks 7–9 are outward-facing/irreversible and each carries a confirmation gate; the Go backend stays up through Task 7 Step 5 for trivial rollback.
