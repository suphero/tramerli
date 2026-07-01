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
