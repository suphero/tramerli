# D1 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up a Cloudflare D1 database with the full Tramerli schema, seed it once from the existing backend data (via the throwaway compose Postgres), and verify it is row-for-row identical to Postgres.

**Architecture:** Mirror the `tramerli-backend` Postgres schema into a D1 (SQLite) migration. Seed by applying the existing migrations into local compose Postgres (`make migrate`), exporting each table as tab-delimited text (`psql COPY … TO STDOUT`), converting to chunked `INSERT` statements with a small pure function, and loading into local D1 with `wrangler`. A verification script compares every table's row count (plus a value-level aggregate) between Postgres and D1. Remote load is deferred to the cutover plan, reusing the same `--remote` scripts.

**Tech Stack:** Cloudflare D1, wrangler 4, Node ESM (`.mjs`) scripts, Vitest 4, compose Postgres 16 (throwaway, seed-time only).

**This is Plan 1 of 3** for the spec `docs/superpowers/specs/2026-07-01-cloudflare-d1-migration-design.md`. Plan 2 = Frontend on D1; Plan 3 = Ingestion Worker + cutover. Nothing here touches request-serving code; the app keeps calling the Go backend until Plan 2.

## Global Constraints

- Worker name stays `tramerli` in `wrangler.jsonc` (WORKER_SELF_REFERENCE depends on the exact match; deploy fails 10143 otherwise). Do **not** rename it. The D1 `database_name` is also `tramerli` — a separate namespace, no conflict.
- D1 binding name is `DB`. Single database, must stay ≤ 10 GB (current data ≈ 300–400 MB).
- Schema and data mirror `tramerli-backend` Postgres **1:1** — every table's row count must match after seed.
- Dates are stored as `TEXT` in `YYYY-MM-DD` form (string compare = chronological).
- Scripts are Node ESM (`.mjs`). Tests are Vitest, co-located as `*.test.ts`, `import { describe, it, expect } from "vitest"`, `@` alias → repo root.
- Generated seed output lives under `d1/seed/` and is git-ignored; only scripts + schema + manifest logic are committed.
- All commands below run from the frontend repo root `tramerli-frontend/` unless stated. The compose container root is its parent (`..`).
- Frequent commits; conventional commit messages.

---

### Task 1: D1 database, schema migration, and wrangler binding

**Files:**
- Create: `d1/migrations/0001_init.sql`
- Modify: `wrangler.jsonc` (add `d1_databases`)
- Modify: `.gitignore` (ignore generated seed output)

**Interfaces:**
- Produces: a local D1 named `tramerli` with binding `DB`, tables `years, brands, brand_years, models, model_years, insurance_prices, cpi_index, source_files`, and indexes `idx_models_brand`, `idx_insurance_prices_period`. Consumed by every later task and by Plan 2/3.

- [ ] **Step 1: Create the remote D1 database**

Run: `npx wrangler d1 create tramerli`
Expected: prints a success block containing a `database_id` (a UUID) and a suggested `[[d1_databases]]` snippet. Copy the `database_id` for Step 2. (Requires being logged in: `npx wrangler login` if prompted; the user's paid account is already set up.)

- [ ] **Step 2: Add the D1 binding to `wrangler.jsonc`**

Insert this top-level key (e.g. after the `"images"` block), replacing `PASTE_DATABASE_ID_HERE` with the id from Step 1:

```jsonc
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "tramerli",
      "database_id": "PASTE_DATABASE_ID_HERE",
      "migrations_dir": "d1/migrations"
    }
  ],
```

- [ ] **Step 3: Write the schema migration**

Create `d1/migrations/0001_init.sql`:

```sql
-- Tramerli D1 schema. Mirrors tramerli-backend Postgres (0001_init + the later
-- cpi_index and idx_insurance_prices_period migrations), folded into one file
-- since D1 starts empty. SQLite dialect: INTEGER for BIGINT, REAL for DOUBLE
-- PRECISION, TEXT (YYYY-MM-DD) for DATE, AUTOINCREMENT for SERIAL.

CREATE TABLE years (
    year INTEGER PRIMARY KEY
);

CREATE TABLE brands (
    code INTEGER PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE brand_years (
    year       INTEGER NOT NULL,
    brand_code INTEGER NOT NULL,
    PRIMARY KEY (year, brand_code)
);

CREATE TABLE models (
    brand_code INTEGER NOT NULL,
    code       INTEGER NOT NULL,
    name       TEXT NOT NULL,
    PRIMARY KEY (brand_code, code)
);
CREATE INDEX idx_models_brand ON models (brand_code);

CREATE TABLE model_years (
    year       INTEGER NOT NULL,
    brand_code INTEGER NOT NULL,
    model_code INTEGER NOT NULL,
    PRIMARY KEY (year, brand_code, model_code)
);

CREATE TABLE insurance_prices (
    brand_code INTEGER NOT NULL,
    model_code INTEGER NOT NULL,
    year       INTEGER NOT NULL,
    period     INTEGER NOT NULL,
    valid_from TEXT NOT NULL,
    valid_to   TEXT NOT NULL,
    price      INTEGER NOT NULL,
    PRIMARY KEY (brand_code, model_code, year, period)
);
CREATE INDEX idx_insurance_prices_period ON insurance_prices (period);

CREATE TABLE cpi_index (
    period INTEGER PRIMARY KEY,
    idx    REAL NOT NULL
);

CREATE TABLE source_files (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    year        INTEGER NOT NULL,
    month       INTEGER NOT NULL,
    revision    INTEGER NOT NULL,
    file_name   TEXT NOT NULL,
    row_count   INTEGER NOT NULL,
    imported_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (year, month)
);
```

- [ ] **Step 4: Ignore generated seed output**

Add to `.gitignore` (under the cloudflare section):

```
# d1 one-time seed output (generated, not committed)
/d1/seed/
```

- [ ] **Step 5: Apply the schema to the local D1**

Run: `npx wrangler d1 migrations apply tramerli --local`
Expected: reports `0001_init.sql` applied successfully (creates a local SQLite under `.wrangler/`).

- [ ] **Step 6: Verify the schema exists**

Run:
```bash
npx wrangler d1 execute tramerli --local --command \
  "SELECT type, name FROM sqlite_master WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%' ORDER BY type, name"
```
Expected: lists the 8 tables above and the 2 indexes (`idx_insurance_prices_period`, `idx_models_brand`).

- [ ] **Step 7: Commit**

```bash
git add d1/migrations/0001_init.sql wrangler.jsonc .gitignore
git commit -m "feat(d1): schema migration and DB binding"
```

---

### Task 2: TSV → INSERT converter (pure, TDD)

**Files:**
- Create: `scripts/copy-to-d1.mjs`
- Create: `scripts/copy-to-d1.test.ts`

**Interfaces:**
- Produces:
  - `fieldToSqlLiteral(raw: string): string` — one Postgres text-COPY field → a SQL literal (`\N`→`NULL`, integers/decimals unquoted, everything else single-quoted with `'`→`''`).
  - `tsvToInserts(table: string, columns: string[], tsv: string, opts?: { chunkSize?: number }): string` — a tab-delimited COPY body → one or more multi-row `INSERT` statements (default 500 rows each). Consumed by Task 3.

- [ ] **Step 1: Write the failing tests**

Create `scripts/copy-to-d1.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { fieldToSqlLiteral, tsvToInserts } from "./copy-to-d1.mjs";

describe("fieldToSqlLiteral", () => {
  it("maps \\N to NULL", () => {
    expect(fieldToSqlLiteral("\\N")).toBe("NULL");
  });
  it("leaves integers unquoted", () => {
    expect(fieldToSqlLiteral("2026")).toBe("2026");
    expect(fieldToSqlLiteral("-5")).toBe("-5");
  });
  it("leaves decimals unquoted", () => {
    expect(fieldToSqlLiteral("1350.0")).toBe("1350.0");
  });
  it("quotes text and doubles single quotes", () => {
    expect(fieldToSqlLiteral("O'CONNOR")).toBe("'O''CONNOR'");
  });
  it("quotes date-like text (dashes are not numeric)", () => {
    expect(fieldToSqlLiteral("2026-06-01")).toBe("'2026-06-01'");
  });
  it("unescapes COPY backslash sequences before quoting", () => {
    expect(fieldToSqlLiteral("a\\tb")).toBe("'a\tb'");
  });
});

describe("tsvToInserts", () => {
  it("builds one multi-row INSERT", () => {
    const tsv = "2026\t31\n2026\t32";
    expect(tsvToInserts("brand_years", ["year", "brand_code"], tsv)).toBe(
      "INSERT INTO brand_years (year, brand_code) VALUES\n(2026, 31),\n(2026, 32);"
    );
  });
  it("chunks rows by chunkSize", () => {
    const tsv = "1\n2\n3";
    const sql = tsvToInserts("years", ["year"], tsv, { chunkSize: 2 });
    expect(sql.match(/INSERT INTO/g)).toHaveLength(2);
  });
  it("ignores trailing blank lines", () => {
    const sql = tsvToInserts("years", ["year"], "1\n2\n");
    expect(sql.match(/\(/g)).toHaveLength(2);
  });
  it("returns empty string for empty input", () => {
    expect(tsvToInserts("years", ["year"], "")).toBe("");
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run scripts/copy-to-d1.test.ts`
Expected: FAIL — cannot resolve `./copy-to-d1.mjs` (module does not exist yet).

- [ ] **Step 3: Write the minimal implementation**

Create `scripts/copy-to-d1.mjs`:

```js
// Pure converters: Postgres text-COPY output (tab-delimited, \N = NULL, backslash
// escapes) -> SQLite/D1 INSERT statements. No fs, no deps: unit-testable alone.

/** One text-COPY field -> a SQL literal. */
export function fieldToSqlLiteral(raw) {
  if (raw === "\\N") return "NULL";
  const unescaped = raw.replace(/\\(.)/g, (_, c) => {
    switch (c) {
      case "t": return "\t";
      case "n": return "\n";
      case "r": return "\r";
      case "\\": return "\\";
      default: return c;
    }
  });
  if (/^-?\d+$/.test(unescaped)) return unescaped;      // integer
  if (/^-?\d+\.\d+$/.test(unescaped)) return unescaped; // decimal (cpi idx)
  return "'" + unescaped.replace(/'/g, "''") + "'";
}

/** A tab-delimited COPY body -> chunked multi-row INSERT statements. */
export function tsvToInserts(table, columns, tsv, { chunkSize = 500 } = {}) {
  const lines = tsv.split("\n").filter((l) => l.length > 0);
  if (lines.length === 0) return "";
  const cols = "(" + columns.join(", ") + ")";
  const statements = [];
  for (let i = 0; i < lines.length; i += chunkSize) {
    const rows = lines
      .slice(i, i + chunkSize)
      .map((line) => "(" + line.split("\t").map(fieldToSqlLiteral).join(", ") + ")");
    statements.push(`INSERT INTO ${table} ${cols} VALUES\n` + rows.join(",\n") + ";");
  }
  return statements.join("\n");
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run scripts/copy-to-d1.test.ts`
Expected: PASS (all cases).

- [ ] **Step 5: Commit**

```bash
git add scripts/copy-to-d1.mjs scripts/copy-to-d1.test.ts
git commit -m "feat(d1): tab-COPY to INSERT converter"
```

---

### Task 3: Seed build script (Postgres export → SQL files + manifest)

**Files:**
- Create: `scripts/seed-build.mjs`

**Interfaces:**
- Consumes: `tsvToInserts` from Task 2; the running compose Postgres.
- Produces: `d1/seed/sql/*.sql` (ordered: `00_*`/`01_*`… dimensions, then `10_insurance_prices_<period>.sql`) and `d1/seed/manifest.json` (`{ tables: { <name>: count }, periods: number[] }`). Consumed by Task 4.

- [ ] **Step 1: Bring Postgres up and apply the existing migrations**

Run (from the container root — its Makefile drives compose):
```bash
make -C .. db-up
make -C .. migrate
```
Expected: `db-up` reports Postgres ready; `migrate` applies all pending migrations (schema + ~75 data months + CPI). This is the proven path that builds the reference dataset.

- [ ] **Step 2: Write the seed-build script**

Create `scripts/seed-build.mjs`:

```js
// One-time seed builder. Exports every table from the compose Postgres as
// tab-delimited COPY text and converts to D1 INSERT files under d1/seed/sql/.
// Throwaway: output is git-ignored. Run: node scripts/seed-build.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tsvToInserts } from "./copy-to-d1.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COMPOSE = path.resolve(ROOT, "..", "docker-compose.yml");
const OUT = path.join(ROOT, "d1", "seed", "sql");
const BIG = 1024 * 1024 * 512; // 512 MB stdout buffer for large tables

// COPY (query) TO STDOUT -> tab-delimited text with \N for NULL.
function copyOut(query) {
  return execFileSync(
    "docker",
    ["compose", "-f", COMPOSE, "exec", "-T", "postgres",
     "psql", "-U", "tramerli", "-d", "tramerli", "-c", `COPY (${query}) TO STDOUT`],
    { encoding: "utf8", maxBuffer: BIG }
  );
}
function scalar(sql) {
  return execFileSync(
    "docker",
    ["compose", "-f", COMPOSE, "exec", "-T", "postgres",
     "psql", "-U", "tramerli", "-d", "tramerli", "-tAc", sql],
    { encoding: "utf8", maxBuffer: BIG }
  ).trim();
}
function rows(tsv) {
  return tsv.split("\n").filter((l) => l.length > 0).length;
}

const DIMENSIONS = [
  ["years",        ["year"],                                   "SELECT year FROM years ORDER BY year"],
  ["brands",       ["code", "name"],                           "SELECT code, name FROM brands ORDER BY code"],
  ["brand_years",  ["year", "brand_code"],                     "SELECT year, brand_code FROM brand_years ORDER BY year, brand_code"],
  ["models",       ["brand_code", "code", "name"],             "SELECT brand_code, code, name FROM models ORDER BY brand_code, code"],
  ["model_years",  ["year", "brand_code", "model_code"],       "SELECT year, brand_code, model_code FROM model_years ORDER BY year, brand_code, model_code"],
  ["cpi_index",    ["period", "idx"],                          "SELECT period, idx FROM cpi_index ORDER BY period"],
  ["source_files", ["year", "month", "revision", "file_name", "row_count"], "SELECT year, month, revision, file_name, row_count FROM source_files ORDER BY year, month, revision"],
];
const IP_COLS = ["brand_code", "model_code", "year", "period", "valid_from", "valid_to", "price"];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const manifest = { tables: {}, periods: [] };

// Dimension tables, numbered 00.. so they sort before insurance_prices (10_*).
DIMENSIONS.forEach(([table, cols, query], i) => {
  const tsv = copyOut(query);
  const n = rows(tsv);
  manifest.tables[table] = n;
  const file = path.join(OUT, `${String(i).padStart(2, "0")}_${table}.sql`);
  writeFileSync(file, tsvToInserts(table, cols, tsv) + "\n");
  console.log(`${table}: ${n} rows`);
});

// insurance_prices: one file per period so each load stays within D1 limits.
const periods = scalar("SELECT string_agg(DISTINCT period::text, ',' ORDER BY period::text) FROM insurance_prices")
  .split(",").filter(Boolean).map(Number);
let ipTotal = 0;
for (const p of periods) {
  const tsv = copyOut(
    `SELECT ${IP_COLS.join(", ")} FROM insurance_prices WHERE period = ${p} ORDER BY brand_code, model_code, year`
  );
  const n = rows(tsv);
  ipTotal += n;
  writeFileSync(path.join(OUT, `10_insurance_prices_${p}.sql`), tsvToInserts("insurance_prices", IP_COLS, tsv) + "\n");
  console.log(`insurance_prices ${p}: ${n} rows`);
}
manifest.tables.insurance_prices = ipTotal;
manifest.periods = periods;

writeFileSync(path.join(ROOT, "d1", "seed", "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`\nmanifest: ${JSON.stringify(manifest.tables)}`);
```

- [ ] **Step 3: Run the seed build**

Run: `node scripts/seed-build.mjs`
Expected: prints a row count per dimension and per period, then a manifest summary. `insurance_prices` total should be in the millions (~6.2M); `years`/`brands` in the tens/hundreds. Files appear under `d1/seed/sql/`.

- [ ] **Step 4: Sanity-check the manifest against Postgres**

Run:
```bash
docker compose -f ../docker-compose.yml exec -T postgres \
  psql -U tramerli -d tramerli -tAc "SELECT COUNT(*) FROM insurance_prices"
```
Expected: the printed number equals `manifest.tables.insurance_prices` (from Step 3). If they differ, the export is incomplete — stop and investigate before loading.

- [ ] **Step 5: Commit**

```bash
git add scripts/seed-build.mjs
git commit -m "feat(d1): one-time seed builder from compose Postgres"
```

---

### Task 4: Load into local D1 and verify parity

**Files:**
- Create: `scripts/seed-load.mjs`
- Create: `scripts/verify-d1.mjs`

**Interfaces:**
- Consumes: `d1/seed/sql/*.sql` (Task 3), the local D1 schema (Task 1), running Postgres (Task 3).
- Produces: `seed-load.mjs` (applies schema + all seed files; `--local` default, `--remote` opt-in — reused by Plan 3 cutover) and `verify-d1.mjs` (row-count + value-aggregate parity vs Postgres; exit 0 = PASS).

- [ ] **Step 1: Write the loader script**

Create `scripts/seed-load.mjs`:

```js
// Loads schema + seed SQL into D1. Local by default; pass --remote for prod.
// Run: node scripts/seed-load.mjs [--remote]
import { execFileSync } from "node:child_process";
import { readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SQL_DIR = path.join(ROOT, "d1", "seed", "sql");
const scope = process.argv.includes("--remote") ? "--remote" : "--local";

function wrangler(args) {
  execFileSync("npx", ["wrangler", ...args], { cwd: ROOT, stdio: "inherit" });
}

if (!existsSync(SQL_DIR)) {
  console.error(`no seed at ${SQL_DIR} — run scripts/seed-build.mjs first`);
  process.exit(1);
}

console.log(`applying schema (${scope}) ...`);
wrangler(["d1", "migrations", "apply", "tramerli", scope]);

const files = readdirSync(SQL_DIR).filter((f) => f.endsWith(".sql")).sort();
console.log(`loading ${files.length} seed files (${scope}) ...`);
for (const f of files) {
  console.log(`  ${f}`);
  wrangler(["d1", "execute", "tramerli", scope, "--file", path.join(SQL_DIR, f)]);
}
console.log("done");
```

- [ ] **Step 2: Load into local D1**

Run: `node scripts/seed-load.mjs`
Expected: applies the schema (already applied → no-op), then loads every file under `d1/seed/sql/` in sorted order (dimensions first, then each period). No errors.

- [ ] **Step 3: Write the verification script**

Create `scripts/verify-d1.mjs`:

```js
// Compares D1 to compose Postgres: per-table row counts + a value-level
// aggregate on the latest period. Exit 0 = PASS. Run: node scripts/verify-d1.mjs [--remote]
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COMPOSE = path.resolve(ROOT, "..", "docker-compose.yml");
const scope = process.argv.includes("--remote") ? "--remote" : "--local";
const BIG = 1024 * 1024 * 64;

function d1(sql) {
  const out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "tramerli", scope, "--json", "--command", sql],
    { cwd: ROOT, encoding: "utf8", maxBuffer: BIG }
  );
  return JSON.parse(out)[0].results[0];
}
function pg(sql) {
  return execFileSync(
    "docker",
    ["compose", "-f", COMPOSE, "exec", "-T", "postgres",
     "psql", "-U", "tramerli", "-d", "tramerli", "-tAc", sql],
    { encoding: "utf8", maxBuffer: BIG }
  ).trim();
}

const TABLES = ["years", "brands", "brand_years", "models", "model_years",
                "insurance_prices", "cpi_index", "source_files"];
let ok = true;

for (const t of TABLES) {
  const a = Number(pg(`SELECT COUNT(*) FROM ${t}`));
  const b = Number(d1(`SELECT COUNT(*) AS c FROM ${t}`).c);
  const match = a === b;
  ok &&= match;
  console.log(`${match ? "OK      " : "MISMATCH"} ${t}: pg=${a} d1=${b}`);
}

// Value-level check: latest period's row count + price sum must match exactly.
const latest = Number(pg("SELECT MAX(period) FROM insurance_prices"));
const pgAgg = pg(`SELECT COUNT(*)||'|'||COALESCE(SUM(price),0) FROM insurance_prices WHERE period = ${latest}`);
const d1Row = d1(`SELECT COUNT(*) AS c, COALESCE(SUM(price),0) AS s FROM insurance_prices WHERE period = ${latest}`);
const d1Agg = `${d1Row.c}|${d1Row.s}`;
const aggMatch = pgAgg === d1Agg;
ok &&= aggMatch;
console.log(`${aggMatch ? "OK      " : "MISMATCH"} insurance_prices@${latest} count|sum: pg=${pgAgg} d1=${d1Agg}`);

console.log(ok ? "\nPASS — D1 matches Postgres" : "\nFAIL — see mismatches above");
process.exit(ok ? 0 : 1);
```

- [ ] **Step 4: Run verification**

Run: `node scripts/verify-d1.mjs`
Expected: an `OK` line for all 8 tables and the latest-period aggregate, ending with `PASS — D1 matches Postgres` (exit 0).

- [ ] **Step 5: Commit**

```bash
git add scripts/seed-load.mjs scripts/verify-d1.mjs
git commit -m "feat(d1): seed loader and Postgres-parity verification"
```

---

## Self-Review

**Spec coverage (Bölüm 1 — Veri katmanı):**
- Schema mirror + dialect deltas → Task 1 ✓
- Indexes preserved → Task 1 (Step 3/6) ✓
- Size headroom (≤10 GB) → Global Constraints ✓
- One-time seed from existing migrations via Postgres export → Tasks 3–4 ✓
- Per-period file splitting for D1 batch limits → Task 3 (Step 2) ✓
- Postgres↔D1 parity verification → Task 4 ✓
- Remote load deferred to cutover, same scripts → noted in header + `--remote` flag ✓

**Placeholder scan:** No TBD/TODO. `PASTE_DATABASE_ID_HERE` is an explicit, instructed user substitution (Step 1→2), not a plan gap. Every code step shows complete code.

**Type consistency:** `fieldToSqlLiteral` / `tsvToInserts` signatures defined in Task 2 are used identically in Task 3's `seed-build.mjs`. Manifest shape `{ tables, periods }` produced in Task 3 is not re-read in Task 4 (Task 4 verifies against live Postgres, not the manifest) — no cross-task type drift. Table/column lists match the schema in Task 1.

**Out of scope (correctly deferred):** route handlers, D1 query layer, calc/slug ports, ingestion Worker, local-dev/compose retirement, backend archive — all Plan 2/3.
