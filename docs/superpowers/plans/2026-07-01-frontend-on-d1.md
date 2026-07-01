# Frontend on D1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Next.js Worker read all catalog/price data and run the valuation directly from D1, retiring every HTTP call to the Go backend, while keeping user-visible behaviour byte-for-byte identical.

**Architecture:** Port the Go valuation (`calc.go`) and slug logic (`slug.go`+`slugMaps`) to pure TS modules. Add a server-only D1 query layer (`lib/db.ts`) and an assembly layer (`lib/catalog-service.ts`) that reproduce the Go store + handlers (slug resolution, calculate orchestration, search). Rewire the two existing clients **without changing their exported signatures**: `lib/catalog.ts` (server) calls the service directly; `lib/api.ts` (browser) calls same-origin `/api/*` route handlers that wrap the same service. Fold in the brand-hub CPU fix and env cleanup.

**Tech Stack:** Next.js 16 (App Router, route handlers), OpenNext Cloudflare (`getCloudflareContext`), Cloudflare D1, Vitest 4, better-sqlite3 (test-only D1 shim).

**This is Plan 2 of 3.** Depends on **Plan 1** (a seeded local D1 with binding `DB`). Plan 3 = Ingestion Worker + cutover.

## Global Constraints

- Do **not** change the exported function signatures or types of `lib/api.ts` and `lib/catalog.ts` — ~25 components/pages import them. Only internals change.
- `lib/db.ts`, `lib/catalog-service.ts`, `lib/d1.ts` are **server-only** (they import `@opennextjs/cloudflare`). Never import them from a client component or from `lib/api.ts`.
- D1 SQL uses positional `?` placeholders. Dates are already `YYYY-MM-DD` text in D1 — no formatting needed (unlike the Go `time.Time` path).
- Valuation and slug output must match the Go originals exactly (ported tests below are copied from the Go test scenarios).
- All data routes stay `export const dynamic = "force-dynamic"` (no ISR under the read-only CF cache).
- Worker name stays `tramerli`. Vitest tests co-located as `*.test.ts`, `import { describe, it, expect } from "vitest"`, `@` alias → repo root.
- Frequent commits; conventional commit messages. Run `npm test` before each commit; it must stay green.

---

### Task 1: Port the valuation math to `lib/calc.ts`

**Files:**
- Create: `lib/calc.ts`
- Create: `lib/calc.test.ts`

**Interfaces:**
- Produces:
  - `calculate(currentPrice: number, tramers: { priceAtDate: number; amount: number }[]): { currentPrice: number; totalRatio: number; currentTramer: number; valueWithTramer: number; warnings: string[] }`
  - `calculateSeries(history: { period: string; price: number; validTo: string }[], tramers: { date: string; priceAtDate: number; amount: number }[]): { period: string; tramersiz: number; tramerli: number }[]`
  - Consumed by Task 4 (`catalog-service.ts`).

- [ ] **Step 1: Write the failing tests** — create `lib/calc.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { calculate, calculateSeries } from "@/lib/calc";

describe("calculate", () => {
  it("computes ratio, tramer and value with rounding", () => {
    const r = calculate(100000, [{ priceAtDate: 200000, amount: 20000 }]);
    expect(r.totalRatio).toBeCloseTo(0.1, 10);
    expect(r.currentTramer).toBe(10000);
    expect(r.valueWithTramer).toBe(90000);
    expect(r.warnings).toEqual([]);
  });
  it("skips a tramer with no valid price and warns", () => {
    const r = calculate(100000, [{ priceAtDate: 0, amount: 5000 }]);
    expect(r.totalRatio).toBe(0);
    expect(r.warnings).toHaveLength(1);
  });
  it("clamps ratio over 100% and warns", () => {
    const r = calculate(100000, [{ priceAtDate: 100000, amount: 150000 }]);
    expect(r.totalRatio).toBe(1);
    expect(r.currentTramer).toBe(100000);
    expect(r.valueWithTramer).toBe(0);
    expect(r.warnings).toHaveLength(1);
  });
});

describe("calculateSeries", () => {
  const history = [
    { period: "2024-01-01", price: 100, validTo: "2024-02-01" },
    { period: "2024-02-01", price: 120, validTo: "2024-03-01" },
  ];
  it("applies a tramer from the month it occurred; last month is unbounded", () => {
    const s = calculateSeries(history, [{ date: "2024-02-15", priceAtDate: 100, amount: 50 }]);
    // Jan: tramer (2024-02-15) not < 2024-02-01 → no effect. Feb is last → counts.
    expect(s[0]).toEqual({ period: "2024-01-01", tramersiz: 100, tramerli: 100 });
    expect(s[1]).toEqual({ period: "2024-02-01", tramersiz: 120, tramerli: 60 });
  });
});
```

- [ ] **Step 2: Run to verify failure** — `npx vitest run lib/calc.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement** — create `lib/calc.ts`:

```ts
// Port of tramerli-backend/internal/domain/calc.go. Pure arithmetic.
export type Tramer = { priceAtDate: number; amount: number };
export type CalcResult = {
  currentPrice: number;
  totalRatio: number;
  currentTramer: number;
  valueWithTramer: number;
  warnings: string[];
};

export function calculate(currentPrice: number, tramers: Tramer[]): CalcResult {
  const warnings: string[] = [];
  let totalRatio = 0;
  for (const t of tramers) {
    if (t.priceAtDate <= 0) {
      warnings.push("a tramer had no valid insurance price at its date and was skipped");
      continue;
    }
    totalRatio += t.amount / t.priceAtDate;
  }
  if (totalRatio > 1) {
    warnings.push("total tramer ratio exceeds 100%; value clamped to 0");
    totalRatio = 1;
  }
  const currentTramer = Math.round(currentPrice * totalRatio); // matches Go math.Round for positive values
  let valueWithTramer = currentPrice - currentTramer;
  if (valueWithTramer < 0) valueWithTramer = 0;
  return { currentPrice, totalRatio, currentTramer, valueWithTramer, warnings };
}

export type MonthPriceInput = { period: string; price: number; validTo: string };
export type DatedTramer = { date: string; priceAtDate: number; amount: number };
export type MonthValue = { period: string; tramersiz: number; tramerli: number };

export function calculateSeries(history: MonthPriceInput[], tramers: DatedTramer[]): MonthValue[] {
  const out: MonthValue[] = [];
  for (let i = 0; i < history.length; i++) {
    const m = history[i];
    const isLast = i === history.length - 1;
    let ratio = 0;
    for (const t of tramers) {
      if (t.priceAtDate <= 0) continue;
      if (t.date < m.validTo || isLast) ratio += t.amount / t.priceAtDate; // ISO string compare == chronological
    }
    if (ratio > 1) ratio = 1;
    let tramerli = m.price - Math.round(m.price * ratio);
    if (tramerli < 0) tramerli = 0;
    out.push({ period: m.period, tramersiz: m.price, tramerli });
  }
  return out;
}
```

- [ ] **Step 4: Run to verify pass** — `npx vitest run lib/calc.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/calc.ts lib/calc.test.ts
git commit -m "feat(d1): port valuation math to lib/calc.ts"
```

---

### Task 2: Port slug + collision resolution to `lib/slug.ts`

**Files:**
- Create: `lib/slug.ts`
- Create: `lib/slug.test.ts`

**Interfaces:**
- Produces:
  - `slugify(s: string): string`
  - `slugMaps(items: { code: number; name: string }[]): { slugByCode: Map<number, string>; codeBySlug: Map<string, number> }`
  - Consumed by Task 4.

- [ ] **Step 1: Write the failing tests** — create `lib/slug.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { slugify, slugMaps } from "@/lib/slug";

describe("slugify", () => {
  it("transliterates Turkish letters and lowercases", () => {
    expect(slugify("Şahin Öztürk")).toBe("sahin-ozturk");
    expect(slugify("İGÜ ıçğ")).toBe("igu-icg");
  });
  it("collapses non-alphanumerics to single dash and trims", () => {
    expect(slugify("  A/B  C--D ")).toBe("a-b-c-d");
  });
});

describe("slugMaps", () => {
  it("first (lowest code) claimant keeps the bare slug; collisions get -code", () => {
    const { slugByCode, codeBySlug } = slugMaps([
      { code: 10, name: "Focus" },
      { code: 3, name: "Focus" },
    ]);
    expect(slugByCode.get(3)).toBe("focus");       // lowest code wins bare
    expect(slugByCode.get(10)).toBe("focus-10");
    expect(codeBySlug.get("focus")).toBe(3);
    expect(codeBySlug.get("focus-10")).toBe(10);
  });
  it("empty name falls back to the code", () => {
    const { slugByCode } = slugMaps([{ code: 7, name: "///" }]);
    expect(slugByCode.get(7)).toBe("7");
  });
});
```

- [ ] **Step 2: Run to verify failure** — `npx vitest run lib/slug.test.ts` → FAIL.

- [ ] **Step 3: Implement** — create `lib/slug.ts`:

```ts
// Port of internal/domain/slug.go (Slugify) + internal/api/slug.go (slugMaps).
const TR: Record<string, string> = {
  "ç": "c", "Ç": "c", "ğ": "g", "Ğ": "g", "ı": "i", "İ": "i",
  "ö": "o", "Ö": "o", "ş": "s", "Ş": "s", "ü": "u", "Ü": "u",
};

export function slugify(input: string): string {
  const s = input.replace(/[çÇğĞıİöÖşŞüÜ]/g, (c) => TR[c] ?? c).toLowerCase();
  let out = "";
  let prevDash = false;
  for (const r of s) {
    if ((r >= "a" && r <= "z") || (r >= "0" && r <= "9")) {
      out += r;
      prevDash = false;
    } else if (out.length > 0 && !prevDash) {
      out += "-";
      prevDash = true;
    }
  }
  return out.replace(/-+$/, "");
}

export type SlugMaps = { slugByCode: Map<number, string>; codeBySlug: Map<string, number> };

export function slugMaps(items: { code: number; name: string }[]): SlugMaps {
  const order = [...items].sort((a, b) => a.code - b.code); // ascending code order (deterministic)
  const slugByCode = new Map<number, string>();
  const codeBySlug = new Map<string, number>();
  for (const it of order) {
    let base = slugify(it.name);
    if (base === "") base = String(it.code);
    let slug = base;
    for (let attempt = 0; ; attempt++) {
      if (!codeBySlug.has(slug)) break;
      slug = attempt === 0 ? `${base}-${it.code}` : `${base}-${it.code}-${attempt + 1}`;
    }
    slugByCode.set(it.code, slug);
    codeBySlug.set(slug, it.code);
  }
  return { slugByCode, codeBySlug };
}
```

- [ ] **Step 4: Run to verify pass** — `npx vitest run lib/slug.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/slug.ts lib/slug.test.ts
git commit -m "feat(d1): port slugify + collision resolution to lib/slug.ts"
```

---

### Task 3: D1 test shim + raw query layer `lib/db.ts`

**Files:**
- Create: `test-support/d1-sqlite.mjs`
- Create: `lib/db.ts`
- Create: `lib/db.test.ts`
- Modify: `package.json` (add `better-sqlite3` devDependency)

**Interfaces:**
- Consumes: a `D1Database` (real at runtime; the shim in tests).
- Produces (all take `db: D1Database` as first arg): `latestPricePeriod`, `latestCommonPeriod`, `listYears`, `listBrands`, `listModels`, `priceAt`, `earliestPrice`, `currentPrice`, `priceHistory`, `brandYears`, `modelYears`, `yearPairs`, `brandModelsWithPrice`, `yearSummary`, `cpiIndex`, `searchVehicles`. Types `Brand`, `Model`, `CurrentPriceInfo`, `MonthPrice`, `Pair`, `ModelPrice`, `YearSummaryRow`, `SearchFilters`, `SearchRow`. Consumed by Task 4.

- [ ] **Step 1: Add the test dependency**

Run: `npm install -D better-sqlite3`
Expected: `better-sqlite3` appears under devDependencies.

- [ ] **Step 2: Write the D1→SQLite shim** — create `test-support/d1-sqlite.mjs`:

```js
// Minimal D1Database shim backed by better-sqlite3 for unit tests. Real D1 is
// SQLite too, so query behaviour matches. Implements only prepare/bind/all/first/run.
import Database from "better-sqlite3";

export function makeTestD1(schemaSql, seedFn) {
  const sqlite = new Database(":memory:");
  sqlite.exec(schemaSql);
  if (seedFn) seedFn(sqlite);
  return {
    prepare(sql) {
      let params = [];
      const stmt = {
        bind(...vals) { params = vals; return stmt; },
        async all() {
          const s = sqlite.prepare(sql);
          return { results: s.reader ? s.all(...params) : (s.run(...params), []), success: true, meta: {} };
        },
        async first(col) {
          const row = sqlite.prepare(sql).get(...params) ?? null;
          return col && row ? row[col] : row;
        },
        async run() { sqlite.prepare(sql).run(...params); return { success: true, meta: {} }; },
      };
      return stmt;
    },
    _sqlite: sqlite,
  };
}
```

- [ ] **Step 3: Write the failing tests** — create `lib/db.test.ts`:

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";
import * as db from "@/lib/db";

const schema = readFileSync(path.resolve(__dirname, "../d1/migrations/0001_init.sql"), "utf8");

// Seed: brand 3 "Ford"; models 143 "Focus", 200 "Fiesta"; year 2020;
// prices at periods 202401 (older) and 202405 (latest). CPI at both.
function seed(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  s.exec(`
    INSERT INTO years (year) VALUES (2020);
    INSERT INTO brands (code, name) VALUES (3, 'Ford');
    INSERT INTO brand_years (year, brand_code) VALUES (2020, 3);
    INSERT INTO models (brand_code, code, name) VALUES (3, 143, 'Focus'), (3, 200, 'Fiesta');
    INSERT INTO model_years (year, brand_code, model_code) VALUES (2020, 3, 143), (2020, 3, 200);
    INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
      (3, 143, 2020, 202401, '2024-01-01', '2024-02-01', 100000),
      (3, 143, 2020, 202405, '2024-05-01', '2024-06-01', 135000),
      (3, 200, 2020, 202405, '2024-05-01', '2024-06-01', 90000);
    INSERT INTO cpi_index (period, idx) VALUES (202401, 1000.0), (202405, 1350.0);
  `);
}

let D1: ReturnType<typeof makeTestD1>;
beforeEach(() => { D1 = makeTestD1(schema, seed) as unknown as ReturnType<typeof makeTestD1>; });

describe("lib/db raw queries", () => {
  it("listYears returns years at the latest period, desc", async () => {
    expect(await db.listYears(D1 as never)).toEqual([2020]);
  });
  it("listBrands returns brands at latest period for a year", async () => {
    expect(await db.listBrands(D1 as never, 2020)).toEqual([{ code: 3, name: "Ford" }]);
  });
  it("listModels returns a brand's models for a year, by name", async () => {
    expect(await db.listModels(D1 as never, 2020, 3)).toEqual([
      { code: 200, name: "Fiesta" }, { code: 143, name: "Focus" },
    ]);
  });
  it("currentPrice picks the newest period with its window", async () => {
    expect(await db.currentPrice(D1 as never, 3, 143, 2020)).toEqual({
      price: 135000, validFrom: "2024-05-01", validTo: "2024-06-01",
    });
  });
  it("priceAt uses the half-open window", async () => {
    expect(await db.priceAt(D1 as never, 3, 143, 2020, "2024-01-15")).toBe(100000);
    expect(await db.priceAt(D1 as never, 3, 143, 2020, "2024-05-01")).toBe(135000);
    expect(await db.priceAt(D1 as never, 3, 143, 2020, "2023-12-31")).toBeNull();
  });
  it("searchVehicles retention_desc computes nominal & real change", async () => {
    const rows = await db.searchVehicles(D1 as never, { sort: "retention_desc", limit: 10, offset: 0 });
    const focus = rows.find((r) => r.model.code === 143)!;
    // nominal 135000/100000 - 1 = +0.35 ; real = 1.35*(1000/1350) - 1 = 0
    expect(focus.nominalChange).toBeCloseTo(0.35, 10);
    expect(focus.realChange).toBeCloseTo(0, 10);
    expect(focus.startPrice).toBe(100000);
  });
});
```

- [ ] **Step 4: Run to verify failure** — `npx vitest run lib/db.test.ts` → FAIL (`lib/db` missing).

- [ ] **Step 5: Implement `lib/db.ts`** (server-only; ports `internal/db/store.go`):

```ts
// Server-only D1 query layer. Ports tramerli-backend/internal/db/store.go.
// Every function takes the D1 binding explicitly (injected in tests).
import type { D1Database } from "@cloudflare/workers-types";

export type Brand = { code: number; name: string };
export type Model = { code: number; name: string };
export type CurrentPriceInfo = { price: number; validFrom: string; validTo: string };
export type MonthPrice = { period: string; price: number; validFrom: string; validTo: string };
export type Pair = { brandCode: number; brandName: string; modelCode: number; modelName: string };
export type ModelPrice = { code: number; name: string; price: number };
export type YearSummaryRow = {
  minPrice: number; maxPrice: number; brandCount: number; modelCount: number;
  validFrom: string; validTo: string;
};
export type SearchFilters = {
  sort: string; yearMin?: number | null; yearMax?: number | null;
  priceMin?: number | null; priceMax?: number | null; limit: number; offset: number;
};
export type SearchRow = {
  year: number; brand: Brand; model: Model; price: number;
  nominalChange: number; realChange: number; startPrice: number;
  endPeriod: number; startPeriod: number;
};

async function scalarInt(db: D1Database, sql: string, ...args: unknown[]): Promise<number> {
  const row = await db.prepare(sql).bind(...args).first<{ v: number }>();
  return Number(row?.v ?? 0);
}

export async function latestPricePeriod(db: D1Database): Promise<number | null> {
  const p = await scalarInt(db, "SELECT COALESCE(MAX(period),0) AS v FROM insurance_prices");
  return p > 0 ? p : null;
}

export async function latestCommonPeriod(db: D1Database): Promise<number | null> {
  const p = await scalarInt(
    db,
    `SELECT COALESCE(MAX(ip.period),0) AS v FROM insurance_prices ip
     WHERE EXISTS (SELECT 1 FROM cpi_index c WHERE c.period = ip.period)`
  );
  return p > 0 ? p : null;
}

export async function listYears(db: D1Database): Promise<number[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare("SELECT DISTINCT year FROM insurance_prices WHERE period = ? ORDER BY year DESC")
    .bind(period).all<{ year: number }>();
  return results.map((r) => r.year);
}

export async function listBrands(db: D1Database, year: number): Promise<Brand[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare(`SELECT DISTINCT b.code, b.name FROM brands b
              JOIN insurance_prices ip ON ip.brand_code = b.code
              WHERE ip.year = ? AND ip.period = ? ORDER BY b.name`)
    .bind(year, period).all<Brand>();
  return results;
}

export async function listModels(db: D1Database, year: number, brandCode: number): Promise<Model[]> {
  const { results } = await db
    .prepare(`SELECT m.code, m.name FROM models m
              JOIN model_years my ON my.brand_code = m.brand_code AND my.model_code = m.code
              WHERE my.year = ? AND m.brand_code = ? ORDER BY m.name`)
    .bind(year, brandCode).all<Model>();
  return results;
}

export async function priceAt(
  db: D1Database, brand: number, model: number, year: number, date: string
): Promise<number | null> {
  const row = await db
    .prepare(`SELECT price FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND year = ?
                AND valid_from <= ? AND valid_to > ?
              ORDER BY valid_from DESC LIMIT 1`)
    .bind(brand, model, year, date, date).first<{ price: number }>();
  return row ? row.price : null;
}

export async function earliestPrice(
  db: D1Database, brand: number, model: number, year: number
): Promise<number | null> {
  const row = await db
    .prepare(`SELECT price FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND year = ?
              ORDER BY period ASC LIMIT 1`)
    .bind(brand, model, year).first<{ price: number }>();
  return row ? row.price : null;
}

export async function currentPrice(
  db: D1Database, brand: number, model: number, year: number
): Promise<CurrentPriceInfo | null> {
  const row = await db
    .prepare(`SELECT price, valid_from AS validFrom, valid_to AS validTo FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND year = ?
              ORDER BY period DESC LIMIT 1`)
    .bind(brand, model, year).first<CurrentPriceInfo>();
  return row ?? null;
}

export async function priceHistory(
  db: D1Database, brand: number, model: number, year: number
): Promise<MonthPrice[]> {
  const { results } = await db
    .prepare(`SELECT valid_from AS period, price, valid_from AS validFrom, valid_to AS validTo
              FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND year = ? ORDER BY period ASC`)
    .bind(brand, model, year).all<MonthPrice>();
  return results;
}

export async function brandYears(db: D1Database, brandCode: number): Promise<number[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare("SELECT DISTINCT year FROM insurance_prices WHERE brand_code = ? AND period = ? ORDER BY year")
    .bind(brandCode, period).all<{ year: number }>();
  return results.map((r) => r.year);
}

export async function modelYears(db: D1Database, brand: number, model: number): Promise<number[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare("SELECT DISTINCT year FROM insurance_prices WHERE brand_code = ? AND model_code = ? AND period = ? ORDER BY year")
    .bind(brand, model, period).all<{ year: number }>();
  return results.map((r) => r.year);
}

export async function yearPairs(db: D1Database, year: number): Promise<Pair[]> {
  const { results } = await db
    .prepare(`SELECT b.code AS brandCode, b.name AS brandName, m.code AS modelCode, m.name AS modelName
              FROM model_years my
              JOIN brands b ON b.code = my.brand_code
              JOIN models m ON m.brand_code = my.brand_code AND m.code = my.model_code
              WHERE my.year = ? ORDER BY b.name, m.name`)
    .bind(year).all<Pair>();
  return results;
}

export async function brandModelsWithPrice(
  db: D1Database, year: number, brandCode: number
): Promise<{ models: ModelPrice[]; validFrom: string; validTo: string }> {
  const period = await latestPricePeriod(db);
  if (period === null) return { models: [], validFrom: "", validTo: "" };
  const { results } = await db
    .prepare(`SELECT m.code, m.name, ip.price, ip.valid_from AS validFrom, ip.valid_to AS validTo
              FROM models m
              JOIN insurance_prices ip ON ip.brand_code = m.brand_code AND ip.model_code = m.code
                AND ip.year = ? AND ip.period = ?
              WHERE m.brand_code = ? ORDER BY m.name`)
    .bind(year, period, brandCode).all<{ code: number; name: string; price: number; validFrom: string; validTo: string }>();
  const models = results.map((r) => ({ code: r.code, name: r.name, price: r.price }));
  const validFrom = results.length ? results[0].validFrom : "";
  const validTo = results.length ? results[0].validTo : "";
  return { models, validFrom, validTo };
}

export async function yearSummary(db: D1Database, year: number): Promise<YearSummaryRow | null> {
  const period = await latestPricePeriod(db);
  if (period === null) return null;
  const row = await db
    .prepare(`SELECT COALESCE(MIN(price),0) AS minPrice, COALESCE(MAX(price),0) AS maxPrice,
                     COUNT(DISTINCT brand_code) AS brandCount, COUNT(*) AS modelCount,
                     MIN(valid_from) AS validFrom, MIN(valid_to) AS validTo
              FROM insurance_prices WHERE year = ? AND period = ?`)
    .bind(year, period).first<YearSummaryRow>();
  if (!row || row.modelCount === 0) return null;
  return row;
}

export async function cpiIndex(db: D1Database, period: number): Promise<number | null> {
  const row = await db.prepare("SELECT idx FROM cpi_index WHERE period = ?").bind(period).first<{ idx: number }>();
  return row ? row.idx : null;
}

export async function searchVehicles(db: D1Database, f: SearchFilters): Promise<SearchRow[]> {
  const dir = f.sort === "price_asc" || f.sort === "retention_asc" ? "ASC" : "DESC";

  if (f.sort === "retention_asc" || f.sort === "retention_desc") {
    const pEnd = await latestCommonPeriod(db);
    if (pEnd === null) return [];
    const pStart = pEnd - 100;
    const cpiEnd = await cpiIndex(db, pEnd);
    const cpiStart = await cpiIndex(db, pStart);
    if (!cpiEnd || !cpiStart) return [];
    const { results } = await db
      .prepare(`SELECT b.code AS bcode, b.name AS bname, m.code AS mcode, m.name AS mname,
                       e.year, e.price, st.price AS startPrice
                FROM insurance_prices e
                JOIN insurance_prices st ON st.brand_code = e.brand_code AND st.model_code = e.model_code
                  AND st.year = e.year AND st.period = ?
                JOIN brands b ON b.code = e.brand_code
                JOIN models m ON m.brand_code = e.brand_code AND m.code = e.model_code
                WHERE e.period = ? AND st.price > 0
                  AND (?1 IS NULL OR e.year  >= ?1) AND (?2 IS NULL OR e.year  <= ?2)
                  AND (?3 IS NULL OR e.price >= ?3) AND (?4 IS NULL OR e.price <= ?4)
                ORDER BY (CAST(e.price AS REAL) / st.price) ${dir}, b.name, m.name
                LIMIT ?5 OFFSET ?6`
        .replace(/\?1/g, "?").replace(/\?2/g, "?").replace(/\?3/g, "?")
        .replace(/\?4/g, "?").replace(/\?5/g, "?").replace(/\?6/g, "?"))
      .bind(pStart, pEnd,
            f.yearMin ?? null, f.yearMin ?? null, f.yearMax ?? null, f.yearMax ?? null,
            f.priceMin ?? null, f.priceMin ?? null, f.priceMax ?? null, f.priceMax ?? null,
            f.limit, f.offset)
      .all<{ bcode: number; bname: string; mcode: number; mname: string; year: number; price: number; startPrice: number }>();
    return results.map((r) => {
      const ratio = r.price / r.startPrice;
      return {
        year: r.year, brand: { code: r.bcode, name: r.bname }, model: { code: r.mcode, name: r.mname },
        price: r.price, nominalChange: ratio - 1, realChange: ratio * (cpiStart / cpiEnd) - 1,
        startPrice: r.startPrice, endPeriod: pEnd, startPeriod: pStart,
      };
    });
  }

  const pEnd = await latestPricePeriod(db);
  if (pEnd === null) return [];
  const { results } = await db
    .prepare(`SELECT b.code AS bcode, b.name AS bname, m.code AS mcode, m.name AS mname, e.year, e.price
              FROM insurance_prices e
              JOIN brands b ON b.code = e.brand_code
              JOIN models m ON m.brand_code = e.brand_code AND m.code = e.model_code
              WHERE e.period = ?
                AND (? IS NULL OR e.year  >= ?) AND (? IS NULL OR e.year  <= ?)
                AND (? IS NULL OR e.price >= ?) AND (? IS NULL OR e.price <= ?)
              ORDER BY e.price ${dir}, b.name, m.name
              LIMIT ? OFFSET ?`)
    .bind(pEnd,
          f.yearMin ?? null, f.yearMin ?? null, f.yearMax ?? null, f.yearMax ?? null,
          f.priceMin ?? null, f.priceMin ?? null, f.priceMax ?? null, f.priceMax ?? null,
          f.limit, f.offset)
    .all<{ bcode: number; bname: string; mcode: number; mname: string; year: number; price: number }>();
  return results.map((r) => ({
    year: r.year, brand: { code: r.bcode, name: r.bname }, model: { code: r.mcode, name: r.mname },
    price: r.price, nominalChange: 0, realChange: 0, startPrice: 0, endPeriod: pEnd, startPeriod: 0,
  }));
}
```

> Note on the retention query placeholders: D1/SQLite positional `?` cannot be reused, so each nullable filter is bound twice (value repeated). The `.replace(...)` normalises the readable `?1..?6` markers to plain `?` in declaration order; the `.bind(...)` list supplies values in that exact order. Keep the bind order in lockstep with the SQL.

- [ ] **Step 6: Run to verify pass** — `npx vitest run lib/db.test.ts` → PASS.

- [ ] **Step 7: Commit**

```bash
git add test-support/d1-sqlite.mjs lib/db.ts lib/db.test.ts package.json package-lock.json
git commit -m "feat(d1): raw D1 query layer + sqlite test shim"
```

---

### Task 4: Assembly layer `lib/catalog-service.ts` (slugs, calculate, search)

**Files:**
- Create: `lib/catalog-service.ts`
- Create: `lib/catalog-service.test.ts`

**Interfaces:**
- Consumes: `lib/db.ts`, `lib/slug.ts`, `lib/calc.ts`.
- Produces (each takes `db: D1Database` first):
  - `getYearsList(db)`, `getBrandsSlugged(db, year)`, `getModelsSlugged(db, year, brandSlug)`, `getVehicleDetail(db, year, brandSlug, modelSlug)`, `getYearUrlPairs(db, year)`, `getPriceHistoryBySlug(db, year, brandSlug, modelSlug)`, `getYearSummaryOut(db, year)`, `getBrandSummaryOut(db, year, brandSlug)`, `searchSlugged(db, filters)`, `runCalculate(db, req)`.
  - Return shapes match the Go JSON responses (see types below). Consumed by Tasks 6, 8.

- [ ] **Step 1: Write the failing tests** — create `lib/catalog-service.test.ts`:

```ts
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
```

- [ ] **Step 2: Run to verify failure** — `npx vitest run lib/catalog-service.test.ts` → FAIL.

- [ ] **Step 3: Implement** — create `lib/catalog-service.ts`:

```ts
// Server-only assembly layer. Ports internal/api/{catalog,summary,search,handlers}.go:
// slug resolution, calculate orchestration, search + slug mapping.
import type { D1Database } from "@cloudflare/workers-types";
import { slugMaps } from "@/lib/slug";
import { calculate, calculateSeries } from "@/lib/calc";
import * as db from "@/lib/db";

export type SlugItem = { code: number; name: string; slug: string };
export type VehicleOut = {
  year: number; brand: SlugItem; model: SlugItem;
  current_price: number; price_valid_from: string; price_valid_to: string; years: number[];
};
export type UrlPairOut = { brand_slug: string; model_slug: string };
export type MonthPriceOut = { period: string; price: number; valid_from: string; valid_to: string };
export type YearSummaryOut = {
  min_price: number; max_price: number; brand_count: number; model_count: number;
  valid_from: string; valid_to: string;
};
export type BrandModelOut = { code: number; name: string; slug: string; price: number };
export type BrandSummaryOut = { models: BrandModelOut[]; valid_from: string; valid_to: string; years: number[] };
export type FinderRowOut = {
  year: number; brand: SlugItem; model: SlugItem; current_price: number;
  nominal_change: number; real_change: number; start_price: number; end_period: number; start_period: number;
};
export type CalcReqInput = {
  brand_code: number; model_code: number; year: number;
  tramers: { date: string; amount: number }[];
};
export type CalcOut = {
  current_price: number; total_ratio: number; current_tramer: number; value_with_tramer: number;
  price_valid_from: string; price_valid_to: string; warnings: string[]; monthly: { period: string; tramersiz: number; tramerli: number }[];
};

export async function getYearsList(d: D1Database): Promise<number[]> {
  return db.listYears(d);
}

export async function getBrandsSlugged(d: D1Database, year: number): Promise<SlugItem[]> {
  const brands = await db.listBrands(d, year);
  const { slugByCode } = slugMaps(brands);
  return brands.map((b) => ({ code: b.code, name: b.name, slug: slugByCode.get(b.code)! }));
}

export async function getModelsSlugged(d: D1Database, year: number, brandSlug: string): Promise<SlugItem[] | null> {
  const brands = await db.listBrands(d, year);
  const bCode = slugMaps(brands).codeBySlug.get(brandSlug);
  if (bCode === undefined) return null;
  const models = await db.listModels(d, year, bCode);
  const { slugByCode } = slugMaps(models);
  return models.map((m) => ({ code: m.code, name: m.name, slug: slugByCode.get(m.code)! }));
}

export async function getVehicleDetail(
  d: D1Database, year: number, brandSlug: string, modelSlug: string
): Promise<VehicleOut | null> {
  const brands = await db.listBrands(d, year);
  const bMaps = slugMaps(brands);
  const bCode = bMaps.codeBySlug.get(brandSlug);
  if (bCode === undefined) return null;
  const bName = brands.find((b) => b.code === bCode)!.name;

  const models = await db.listModels(d, year, bCode);
  const mMaps = slugMaps(models);
  const mCode = mMaps.codeBySlug.get(modelSlug);
  if (mCode === undefined) return null;
  const mName = models.find((m) => m.code === mCode)!.name;

  const cur = await db.currentPrice(d, bCode, mCode, year);
  if (!cur) return null;
  const years = await db.modelYears(d, bCode, mCode);

  return {
    year,
    brand: { code: bCode, name: bName, slug: bMaps.slugByCode.get(bCode)! },
    model: { code: mCode, name: mName, slug: mMaps.slugByCode.get(mCode)! },
    current_price: cur.price, price_valid_from: cur.validFrom, price_valid_to: cur.validTo, years,
  };
}

export async function getYearUrlPairs(d: D1Database, year: number): Promise<UrlPairOut[]> {
  const pairs = await db.yearPairs(d, year);
  const allBrands = await db.listBrands(d, year);
  const brandSlugByCode = slugMaps(allBrands).slugByCode;

  const modelsByBrand = new Map<number, { code: number; name: string }[]>();
  for (const p of pairs) {
    const arr = modelsByBrand.get(p.brandCode) ?? [];
    arr.push({ code: p.modelCode, name: p.modelName });
    modelsByBrand.set(p.brandCode, arr);
  }
  const modelSlugByBrand = new Map<number, Map<number, string>>();
  for (const [bc, ms] of modelsByBrand) modelSlugByBrand.set(bc, slugMaps(ms).slugByCode);

  const out: UrlPairOut[] = [];
  for (const p of pairs) {
    const bs = brandSlugByCode.get(p.brandCode);
    const ms = modelSlugByBrand.get(p.brandCode)?.get(p.modelCode);
    if (!bs || !ms) continue; // never emit an unresolvable URL
    out.push({ brand_slug: bs, model_slug: ms });
  }
  return out;
}

export async function getPriceHistoryBySlug(
  d: D1Database, year: number, brandSlug: string, modelSlug: string
): Promise<MonthPriceOut[] | null> {
  const brands = await db.listBrands(d, year);
  const bCode = slugMaps(brands).codeBySlug.get(brandSlug);
  if (bCode === undefined) return null;
  const models = await db.listModels(d, year, bCode);
  const mCode = slugMaps(models).codeBySlug.get(modelSlug);
  if (mCode === undefined) return null;
  const hist = await db.priceHistory(d, bCode, mCode, year);
  if (hist.length === 0) return null;
  return hist.map((m) => ({ period: m.period, price: m.price, valid_from: m.validFrom, valid_to: m.validTo }));
}

export async function getYearSummaryOut(d: D1Database, year: number): Promise<YearSummaryOut | null> {
  const s = await db.yearSummary(d, year);
  if (!s) return null;
  return {
    min_price: s.minPrice, max_price: s.maxPrice, brand_count: s.brandCount,
    model_count: s.modelCount, valid_from: s.validFrom, valid_to: s.validTo,
  };
}

export async function getBrandSummaryOut(d: D1Database, year: number, brandSlug: string): Promise<BrandSummaryOut | null> {
  const brands = await db.listBrands(d, year);
  const bCode = slugMaps(brands).codeBySlug.get(brandSlug);
  if (bCode === undefined) return null;
  const allModels = await db.listModels(d, year, bCode);
  const slugByCode = slugMaps(allModels).slugByCode;
  const { models, validFrom, validTo } = await db.brandModelsWithPrice(d, year, bCode);
  const years = await db.brandYears(d, bCode);
  const out: BrandSummaryOut = { models: [], valid_from: validFrom, valid_to: validTo, years };
  for (const m of models) {
    const slug = slugByCode.get(m.code);
    if (!slug) continue;
    out.models.push({ code: m.code, name: m.name, slug, price: m.price });
  }
  return out;
}

export async function searchSlugged(d: D1Database, f: db.SearchFilters): Promise<FinderRowOut[]> {
  const rows = await db.searchVehicles(d, f);
  const brandSlugByYear = new Map<number, Map<number, string>>();
  const modelSlugByYB = new Map<string, Map<number, string>>();
  const out: FinderRowOut[] = [];
  for (const row of rows) {
    let bm = brandSlugByYear.get(row.year);
    if (!bm) { bm = slugMaps(await db.listBrands(d, row.year)).slugByCode; brandSlugByYear.set(row.year, bm); }
    const key = `${row.year}:${row.brand.code}`;
    let mm = modelSlugByYB.get(key);
    if (!mm) { mm = slugMaps(await db.listModels(d, row.year, row.brand.code)).slugByCode; modelSlugByYB.set(key, mm); }
    const bSlug = bm.get(row.brand.code);
    const mSlug = mm.get(row.model.code);
    if (!bSlug || !mSlug) continue;
    out.push({
      year: row.year,
      brand: { code: row.brand.code, name: row.brand.name, slug: bSlug },
      model: { code: row.model.code, name: row.model.name, slug: mSlug },
      current_price: row.price, nominal_change: row.nominalChange, real_change: row.realChange,
      start_price: row.startPrice, end_period: row.endPeriod, start_period: row.startPeriod,
    });
  }
  return out;
}

export async function runCalculate(d: D1Database, req: CalcReqInput): Promise<CalcOut | null> {
  const cur = await db.currentPrice(d, req.brand_code, req.model_code, req.year);
  if (!cur) return null;

  const warnings: string[] = [];
  const tramers: { priceAtDate: number; amount: number }[] = [];
  const dated: { date: string; priceAtDate: number; amount: number }[] = [];
  for (const t of req.tramers) {
    let price = await db.priceAt(d, req.brand_code, req.model_code, req.year, t.date);
    if (price === null) {
      price = await db.earliestPrice(d, req.brand_code, req.model_code, req.year);
      if (price !== null) warnings.push(`tramer date ${t.date} precedes available data; used earliest known price`);
    }
    const p = price ?? 0;
    tramers.push({ priceAtDate: p, amount: t.amount });
    dated.push({ date: t.date, priceAtDate: p, amount: t.amount });
  }

  const calc = calculate(cur.price, tramers);
  const allWarnings = [...warnings, ...calc.warnings];

  const hist = await db.priceHistory(d, req.brand_code, req.model_code, req.year);
  const monthly = calculateSeries(
    hist.map((m) => ({ period: m.validFrom, price: m.price, validTo: m.validTo })),
    dated
  );

  return {
    current_price: calc.currentPrice, total_ratio: calc.totalRatio, current_tramer: calc.currentTramer,
    value_with_tramer: calc.valueWithTramer, price_valid_from: cur.validFrom, price_valid_to: cur.validTo,
    warnings: allWarnings, monthly,
  };
}
```

- [ ] **Step 4: Run to verify pass** — `npx vitest run lib/catalog-service.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/catalog-service.ts lib/catalog-service.test.ts
git commit -m "feat(d1): catalog assembly layer (slugs, calculate, search)"
```

---

### Task 5: Runtime D1 binding accessor + generated types

**Files:**
- Create: `lib/d1.ts`
- Modify: `next.config.ts` (ensure `initOpenNextCloudflareForDev()` runs on host dev)
- Create: `cloudflare-env.d.ts` (via `wrangler types`)

**Interfaces:**
- Produces: `getDb(): D1Database` — returns `getCloudflareContext().env.DB`. Consumed by Tasks 6 and 8.

- [ ] **Step 1: Generate binding types**

Run: `npx wrangler types`
Expected: writes `cloudflare-env.d.ts` (or `worker-configuration.d.ts`) declaring `interface CloudflareEnv { DB: D1Database; ... }`. Commit whatever filename it emits.

- [ ] **Step 2: Create the accessor** — create `lib/d1.ts`:

```ts
// Server-only. Resolves the D1 binding from the OpenNext Cloudflare context.
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database } from "@cloudflare/workers-types";

export function getDb(): D1Database {
  const { env } = getCloudflareContext();
  const dbBinding = (env as { DB?: D1Database }).DB;
  if (!dbBinding) throw new Error("D1 binding DB is not available in this context");
  return dbBinding;
}
```

- [ ] **Step 3: Ensure OpenNext dev bindings are initialised**

Read `next.config.ts`. Confirm it calls `initOpenNextCloudflareForDev()` (guarded today by `SKIP_CLOUDFLARE_DEV`). On host dev this must run so `getDb()` works under `next dev`. If the guard is present, leave the code but the host `.env.local` must NOT set `SKIP_CLOUDFLARE_DEV` (documented in Task 10). No code change if `initOpenNextCloudflareForDev()` is already invoked unconditionally-except-for-the-env-flag.

Run: `npx tsc --noEmit`
Expected: passes (types resolve for `getCloudflareContext` and `D1Database`).

- [ ] **Step 4: Commit**

```bash
git add lib/d1.ts cloudflare-env.d.ts next.config.ts
git commit -m "feat(d1): runtime binding accessor + generated env types"
```

---

### Task 6: Browser-facing route handlers under `app/api/`

**Files:**
- Create: `app/api/years/route.ts`
- Create: `app/api/years/[year]/brands/route.ts`
- Create: `app/api/years/[year]/brands/[brand]/models/route.ts`
- Create: `app/api/calculate/route.ts`
- Create: `app/api/catalog/[year]/[brand]/[model]/prices/route.ts`

**Interfaces:**
- Consumes: `getDb()` (Task 5), `lib/catalog-service.ts` (Task 4), `lib/db.ts` (Task 3).
- Produces: JSON endpoints matching the Go API paths (minus the `/api` prefix). Consumed by `lib/api.ts` (Task 7). Note `{brand}` is a numeric **code** in `/years/...` (browser calculator) and a **slug** in `/catalog/...` — identical to Go.

- [ ] **Step 1: Implement the GET catalog list handlers**

Create `app/api/years/route.ts`:
```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getYearsList } from "@/lib/catalog-service";
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(await getYearsList(getDb()));
}
```

Create `app/api/years/[year]/brands/route.ts`:
```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { listBrands } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  const y = Number(year);
  if (!Number.isInteger(y)) return NextResponse.json({ error: "invalid year" }, { status: 400 });
  return NextResponse.json(await listBrands(getDb(), y)); // [{code,name}] — codes for the calculator
}
```

Create `app/api/years/[year]/brands/[brand]/models/route.ts`:
```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { listModels } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ year: string; brand: string }> }) {
  const { year, brand } = await params;
  const y = Number(year), b = Number(brand);
  if (!Number.isInteger(y) || !Number.isInteger(b))
    return NextResponse.json({ error: "invalid path" }, { status: 400 });
  return NextResponse.json(await listModels(getDb(), y, b));
}
```

Create `app/api/catalog/[year]/[brand]/[model]/prices/route.ts`:
```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getPriceHistoryBySlug } from "@/lib/catalog-service";
export const dynamic = "force-dynamic";
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ year: string; brand: string; model: string }> }
) {
  const { year, brand, model } = await params;
  const y = Number(year);
  if (!Number.isInteger(y)) return NextResponse.json({ error: "invalid year" }, { status: 400 });
  const hist = await getPriceHistoryBySlug(getDb(), y, brand, model);
  if (hist === null) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(hist);
}
```

- [ ] **Step 2: Implement the POST calculate handler**

Create `app/api/calculate/route.ts`:
```ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { runCalculate } from "@/lib/catalog-service";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  let body: { brand_code: number; model_code: number; year: number; tramers?: { date: string; amount: number }[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  const tramers = body.tramers ?? [];
  if (tramers.length > 50) return NextResponse.json({ error: "too many tramer records" }, { status: 400 });
  const out = await runCalculate(getDb(), {
    brand_code: body.brand_code, model_code: body.model_code, year: body.year, tramers,
  });
  if (out === null) return NextResponse.json({ error: "no current price for this vehicle" }, { status: 404 });
  return NextResponse.json(out);
}
```

- [ ] **Step 3: Verify types compile**

Run: `npx tsc --noEmit`
Expected: passes.

- [ ] **Step 4: Commit**

```bash
git add app/api/years app/api/calculate app/api/catalog
git commit -m "feat(d1): browser-facing route handlers over D1"
```

---

### Task 7: Point `lib/api.ts` at same-origin `/api`

**Files:**
- Modify: `lib/api.ts`
- Modify: `lib/api.test.ts` (update base URL expectation)

**Interfaces:**
- Unchanged exported signatures (`getYears`, `getBrands`, `getModels`, `calculate`, `getPriceHistory`). Only `baseUrl()`/paths change.

- [ ] **Step 1: Update the base URL and paths**

In `lib/api.ts`, replace `baseUrl()` and prefix every path with `/api`:
```ts
function baseUrl(): string {
  // Same-origin Next.js route handlers now back the browser client.
  return "/api";
}
```
Then change the five paths to include the prefix via `baseUrl()` (they already concatenate `baseUrl() + path`), and update each path string:
- `getYears`: `"/years"` (→ `/api/years`)
- `getBrands`: `` `/years/${year}/brands` ``
- `getModels`: `` `/years/${year}/brands/${brandCode}/models` ``
- `calculate`: `"/calculate"`
- `getPriceHistory`: `` `/catalog/${year}/${brandSlug}/${modelSlug}/prices` ``

(The path strings are unchanged from today; only `baseUrl()` differs, so most of this task is deleting the `NEXT_PUBLIC_API_URL` lookup.)

- [ ] **Step 2: Update `lib/api.test.ts`**

Read `lib/api.test.ts`. Wherever it stubs `NEXT_PUBLIC_API_URL` or asserts an absolute URL, change the expected fetch URL to the `/api`-prefixed same-origin path (e.g. expect `fetch` called with `/api/years`). Remove any env stubbing for `NEXT_PUBLIC_API_URL`.

- [ ] **Step 3: Run the client tests**

Run: `npx vitest run lib/api.test.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add lib/api.ts lib/api.test.ts
git commit -m "feat(d1): browser client calls same-origin /api"
```

---

### Task 8: Rewire `lib/catalog.ts` to call the service directly

**Files:**
- Modify: `lib/catalog.ts`
- Modify: `lib/catalog.test.ts`

**Interfaces:**
- Unchanged exported signatures/types (`getCatalogYears`, `getCatalogBrands`, `getCatalogModels`, `getVehicle`, `getYearUrls`, `getPriceHistory`, `searchVehicles`, `getYearSummary`, `getBrandSummary`, plus the exported types). Internals switch from HTTP `get<T>()` to direct service calls.

- [ ] **Step 1: Rewrite the internals**

Replace the `catalogBase()` + `get<T>()` HTTP helpers and each function body so they call `getDb()` + `lib/catalog-service.ts`, keeping return types identical. Full new `lib/catalog.ts`:

```ts
import type { MonthPrice } from "@/lib/api";
import { getDb } from "@/lib/d1";
import * as svc from "@/lib/catalog-service";
import type { SearchFilters } from "@/lib/db";

export type CatalogItem = { code: number; name: string; slug: string };
export type Vehicle = {
  year: number; brand: CatalogItem; model: CatalogItem;
  current_price: number; price_valid_from: string; price_valid_to: string; years: number[];
};
export type UrlPair = { brand_slug: string; model_slug: string };

export async function getCatalogYears(): Promise<number[]> {
  const years = await svc.getYearsList(getDb());
  return [...new Set(years)].filter((y) => Number.isInteger(y)).sort((a, b) => a - b);
}
export async function getCatalogBrands(year: number): Promise<CatalogItem[]> {
  return svc.getBrandsSlugged(getDb(), year);
}
export async function getCatalogModels(year: number, brandSlug: string): Promise<CatalogItem[]> {
  return (await svc.getModelsSlugged(getDb(), year, brandSlug)) ?? [];
}
export async function getVehicle(year: number, brandSlug: string, modelSlug: string): Promise<Vehicle | null> {
  return svc.getVehicleDetail(getDb(), year, brandSlug, modelSlug);
}
export async function getYearUrls(year: number): Promise<UrlPair[]> {
  return svc.getYearUrlPairs(getDb(), year);
}
export async function getPriceHistory(year: number, brandSlug: string, modelSlug: string): Promise<MonthPrice[]> {
  return (await svc.getPriceHistoryBySlug(getDb(), year, brandSlug, modelSlug)) ?? [];
}

export type FinderRow = {
  year: number; brand: CatalogItem; model: CatalogItem; current_price: number;
  nominal_change: number; real_change: number; start_price: number; end_period: number; start_period: number;
};

export async function searchVehicles(params: Record<string, string | number>): Promise<FinderRow[]> {
  const num = (k: string) => (params[k] !== undefined && params[k] !== "" ? Number(params[k]) : null);
  const f: SearchFilters = {
    sort: (params.sort as string) || "price_desc",
    yearMin: num("year_min"), yearMax: num("year_max"),
    priceMin: num("price_min"), priceMax: num("price_max"),
    limit: num("limit") ?? 50, offset: num("offset") ?? 0,
  };
  return svc.searchSlugged(getDb(), f);
}

export type YearSummary = {
  min_price: number; max_price: number; brand_count: number; model_count: number;
  valid_from: string; valid_to: string;
};
export type BrandModel = { code: number; name: string; slug: string; price: number };
export type BrandSummary = { models: BrandModel[]; valid_from: string; valid_to: string; years: number[] };

export async function getYearSummary(year: number): Promise<YearSummary | null> {
  return svc.getYearSummaryOut(getDb(), year);
}
export async function getBrandSummary(year: number, brandSlug: string): Promise<BrandSummary | null> {
  return svc.getBrandSummaryOut(getDb(), year, brandSlug);
}
```

> Behaviour parity note: the Go search clamps `limit` to `maxSearchLimit=100` and defaults to 50; presets serve a cached top-500. Here the same defaults apply (default 50). The 24h preset cache is a performance optimisation deferred to Task 10's note — not a behavioural requirement (results are identical, just recomputed per request under low traffic).

- [ ] **Step 2: Update `lib/catalog.test.ts`**

Read `lib/catalog.test.ts` (it currently mocks `fetch`). Replace the fetch-mock setup with the `makeTestD1` shim (as in Task 3/4 tests): seed a small dataset, mock `@/lib/d1`'s `getDb` to return the shim, and assert the same public outputs. Keep the existing assertions on shapes where possible.

Mock pattern:
```ts
import { vi } from "vitest";
vi.mock("@/lib/d1", () => ({ getDb: () => testDb }));
```
(where `testDb` is the `makeTestD1(...)` instance, declared before the mock via `vi.hoisted` or module-scope + `beforeEach`).

- [ ] **Step 3: Run the catalog tests + full suite**

Run: `npx vitest run lib/catalog.test.ts`
Expected: PASS.
Run: `npm test`
Expected: entire suite PASS (server components import unchanged signatures, so page/component tests keep working — some may need their `@/lib/catalog` mocks unchanged since they mock the module, not fetch).

- [ ] **Step 4: Commit**

```bash
git add lib/catalog.ts lib/catalog.test.ts
git commit -m "feat(d1): server catalog client reads D1 directly"
```

---

### Task 9: Brand-hub CPU fix — bound the rendered model list

**Files:**
- Modify: `components/HubModelList.tsx`
- Create: `components/HubModelList.client.tsx`
- Modify: `components/HubModelList.test.tsx`

**Interfaces:**
- `HubModelList` keeps its props (`year`, `brandSlug`, `models`). It renders at most `INITIAL` rows server-side and reveals the rest via a client toggle, so a force-dynamic render never SSRs an unbounded list.

- [ ] **Step 1: Write the failing test** — update `components/HubModelList.test.tsx` to assert bounding. Add:

```ts
it("renders only the first 50 rows initially when the list is large", () => {
  const models = Array.from({ length: 120 }, (_, i) => ({
    code: i + 1, name: `M${i + 1}`, slug: `m-${i + 1}`, price: 1000 + i,
  }));
  render(<HubModelList year={2020} brandSlug="ford" models={models} />);
  const links = screen.getAllByRole("link");
  expect(links.length).toBe(50);
  expect(screen.getByRole("button", { name: /tümünü göster/i })).toBeInTheDocument();
});
```
(Keep any existing small-list test; a list ≤ 50 shows all and no button.)

- [ ] **Step 2: Run to verify failure** — `npx vitest run components/HubModelList.test.tsx` → FAIL (renders all 120).

- [ ] **Step 3: Implement the split**

Rewrite `components/HubModelList.tsx` to render the first `INITIAL` server-side and delegate the remainder to a client expander:

```tsx
import Link from "next/link";
import type { BrandModel } from "@/lib/catalog";
import { formatCurrency } from "@/lib/format";
import { HubModelListExpander } from "@/components/HubModelList.client";

const INITIAL = 50;

function Row({ year, brandSlug, m }: { year: number; brandSlug: string; m: BrandModel }) {
  return (
    <li key={m.slug}>
      <Link
        href={`/hesapla/${year}/${brandSlug}/${m.slug}`}
        prefetch={false}
        className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
      >
        <span className="font-medium text-foreground">{m.name}</span>
        <span className="font-semibold tabular-nums text-foreground">{formatCurrency(m.price)}</span>
      </Link>
    </li>
  );
}

export function HubModelList({ year, brandSlug, models }: { year: number; brandSlug: string; models: BrandModel[] }) {
  const head = models.slice(0, INITIAL);
  const rest = models.slice(INITIAL);
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <ol>
        {head.map((m) => <Row key={m.slug} year={year} brandSlug={brandSlug} m={m} />)}
        {rest.length > 0 && <HubModelListExpander year={year} brandSlug={brandSlug} models={rest} />}
      </ol>
    </div>
  );
}
```

Create `components/HubModelList.client.tsx`:
```tsx
"use client";
import { useState } from "react";
import Link from "next/link";
import type { BrandModel } from "@/lib/catalog";
import { formatCurrency } from "@/lib/format";

export function HubModelListExpander({
  year, brandSlug, models,
}: { year: number; brandSlug: string; models: BrandModel[] }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <li className="border-b border-border last:border-b-0">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full px-4 py-3 text-left text-sm font-medium text-primary hover:bg-muted"
        >
          {models.length} modeli daha göster — Tümünü göster
        </button>
      </li>
    );
  }
  return (
    <>
      {models.map((m) => (
        <li key={m.slug}>
          <Link
            href={`/hesapla/${year}/${brandSlug}/${m.slug}`}
            prefetch={false}
            className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
          >
            <span className="font-medium text-foreground">{m.name}</span>
            <span className="font-semibold tabular-nums text-foreground">{formatCurrency(m.price)}</span>
          </Link>
        </li>
      ))}
    </>
  );
}
```

> Why this fixes CPU: only `INITIAL` rows are server-rendered per request; the overflow list is emitted once as client props but React reconciles it lazily on the client after the user opts in, keeping the Worker's SSR work bounded regardless of brand size. SEO is preserved for the top 50 rows plus the full `ItemList` JSON-LD already emitted by the page; a follow-up can add a `?tum=1` server-rendered full page for crawlers if needed.

- [ ] **Step 4: Run to verify pass** — `npx vitest run components/HubModelList.test.tsx` → PASS.

- [ ] **Step 5: Commit**

```bash
git add components/HubModelList.tsx components/HubModelList.client.tsx components/HubModelList.test.tsx
git commit -m "fix(hesapla): bound brand-hub model list to cap Worker SSR CPU"
```

---

### Task 10: Config cleanup, env, and full green build

**Files:**
- Modify: `.env.example`
- Modify: `docker-compose.yml` (container root, `../docker-compose.yml`) — drop obsolete frontend env
- Modify: `README.md` / `CLAUDE.md` (env var list)

**Interfaces:** none (housekeeping + verification gate for the whole plan).

- [ ] **Step 1: Remove obsolete env references**

Delete from `.env.example` and any compose frontend `environment:` block: `NEXT_PUBLIC_API_URL`, `API_INTERNAL_URL`, `CATALOG_PROXY_KEY`. (`SKIP_CLOUDFLARE_DEV` handling: on the host, do NOT set it so OpenNext dev bindings initialise; leave the code guard intact for now — its full removal + compose retirement is Plan 3.) Grep to confirm no runtime code still reads them:

```bash
grep -rn "NEXT_PUBLIC_API_URL\|API_INTERNAL_URL\|CATALOG_PROXY_KEY" app components lib
```
Expected: no matches in runtime code (only historical mentions in docs, which you update).

- [ ] **Step 2: Update docs**

In `CLAUDE.md` (frontend) and `README.md`, update the environment-variables section: remove the three vars above; add the `DB` D1 binding note and that the browser client now uses same-origin `/api`.

- [ ] **Step 3: Full test suite**

Run: `npm test`
Expected: entire Vitest suite PASS.

- [ ] **Step 4: Typecheck + lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: both pass.

- [ ] **Step 5: End-to-end smoke on the real Worker + local D1**

With the Plan-1 local D1 seeded, run: `npm run preview`
Then verify manually (browser or curl against the preview URL):
- `/` renders.
- `/hesapla/<year>/<brand>` (a real seeded year/brand slug) renders the bounded model list.
- `/hesapla/<year>/<brand>/<model>` renders with price history.
- `GET /api/years` returns a JSON array.
- `POST /api/calculate` with a real `{brand_code,model_code,year,tramers}` returns the expected shape.
- `/bul/en-yuksek-degerli-araclar` renders finder rows.

Expected: all succeed reading from D1 (no calls to the Go backend). If `getDb()` throws "binding not available", confirm `wrangler.jsonc` has the `DB` binding and `initOpenNextCloudflareForDev()`/preview picked it up.

- [ ] **Step 6: Commit**

```bash
git add .env.example ../docker-compose.yml CLAUDE.md README.md
git commit -m "chore(d1): drop obsolete backend env; docs for D1 + /api"
```

---

## Self-Review

**Spec coverage (Bölüm 2 + Bölüm 5):**
- Route handlers for browser (`/api/*`) → Task 6 ✓
- Server components + sitemaps query D1 directly → Task 8 (catalog.ts internals; sitemaps import catalog.ts, unchanged signatures) ✓
- `calc.go` → `lib/calc.ts` → Task 1 ✓
- `Slugify`+collision → `lib/slug.ts` → Task 2 ✓
- Search retention/CPI port → Task 3 (`searchVehicles`) + Task 4 (`searchSlugged`) ✓
- Removal of `NEXT_PUBLIC_API_URL`/`API_INTERNAL_URL`/`CATALOG_PROXY_KEY`/CORS → Task 7/8/10 ✓
- Brand-hub CPU fix (bounded list) → Task 9 ✓
- D1 binding wiring (`getCloudflareContext().env.DB`) → Task 5 ✓

**Placeholder scan:** No TBD/TODO. Tasks 7/8/9 that modify existing test files instruct reading the file then applying a specific, described change (the files' exact current contents differ per repo state) — each gives the concrete new expectation and mock pattern, not a vague "update tests". Every new file is shown in full.

**Type consistency:** `db.SearchFilters`/`db.SearchRow` (Task 3) are consumed unchanged in Task 4's `searchSlugged` and Task 8's `searchVehicles`. `getDb()` (Task 5) is the single binding accessor used by Tasks 6 and 8. Service return types (`VehicleOut`, `FinderRowOut`, `CalcOut`, `YearSummaryOut`, `BrandSummaryOut`) map field-for-field to the JSON the Go handlers emit and to `lib/catalog.ts`'s existing exported types (verified against `catalog.ts` types: `Vehicle`, `FinderRow`, `YearSummary`, `BrandSummary`).

**Deferred (Plan 3):** ingestion Worker, compose/Makefile retirement, full `SKIP_CLOUDFLARE_DEV` removal, backend archive, remote D1 load, preset caching optimisation.
