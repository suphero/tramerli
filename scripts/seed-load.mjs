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

// Make the load idempotent/resumable: reset before reloading so re-running
// (e.g. after a dropped remote connection) never hits UNIQUE constraint
// failures. Small dimension tables are reset in one shot; the large
// insurance_prices table is reset per-period, right before its file loads,
// to avoid a single unbounded DELETE against remote D1.
const DIMENSION_TABLES = [
  "years",
  "brands",
  "brand_years",
  "models",
  "model_years",
  "cpi_index",
  "source_files",
];
console.log(`resetting dimension tables (${scope}) ...`);
wrangler([
  "d1",
  "execute",
  "tramerli",
  scope,
  "--command",
  DIMENSION_TABLES.map((t) => `DELETE FROM ${t}`).join("; "),
]);

const files = readdirSync(SQL_DIR).filter((f) => f.endsWith(".sql")).sort();
console.log(`loading ${files.length} seed files (${scope}) ...`);
const PERIOD_FILE_RE = /^10_insurance_prices_(\d{6})\.sql$/;
for (const f of files) {
  const match = f.match(PERIOD_FILE_RE);
  if (match) {
    const period = match[1];
    console.log(`  resetting insurance_prices period=${period}`);
    wrangler([
      "d1",
      "execute",
      "tramerli",
      scope,
      "--command",
      `DELETE FROM insurance_prices WHERE period=${period}`,
    ]);
  }
  console.log(`  ${f}`);
  wrangler(["d1", "execute", "tramerli", scope, "--file", path.join(SQL_DIR, f)]);
}
console.log("done");
