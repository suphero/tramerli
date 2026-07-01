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
