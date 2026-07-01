// Loads schema + seed SQL into D1. Local by default; pass --remote for prod.
// Run: node scripts/seed-load.mjs [--remote]
//
// Idempotent + resilient: each file is loaded as a (reset-its-scope + load) unit,
// retried on failure. Remote D1 `execute --file` uses the async import API, which
// occasionally errors transiently ("Not currently importing anything") — the retry
// (with a fresh reset each attempt) makes a full ~6M-row remote seed robust and
// safely re-runnable after any drop, without ever hitting UNIQUE constraints.
import { execFileSync } from "node:child_process";
import { readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SQL_DIR = path.join(ROOT, "d1", "seed", "sql");
const scope = process.argv.includes("--remote") ? "--remote" : "--local";
const MAX_ATTEMPTS = 4;
const RETRY_DELAY_MS = 5000;
const PERIOD_FILE_RE = /^10_insurance_prices_(\d{6})\.sql$/;

function wrangler(args) {
  execFileSync("npx", ["wrangler", ...args], { cwd: ROOT, stdio: "inherit" });
}
function wranglerTry(args) {
  try {
    execFileSync("npx", ["wrangler", ...args], { cwd: ROOT, stdio: "inherit" });
    return true;
  } catch {
    return false;
  }
}
function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function d1(cmdArgs) {
  return ["d1", "execute", "tramerli", scope, ...cmdArgs];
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
  const match = f.match(PERIOD_FILE_RE);
  // Reset scope for this file so a retry after a partial load stays idempotent:
  // insurance_prices per-period (avoids an unbounded remote DELETE); dimension
  // files delete their own (small) table, derived from the "NN_<table>.sql" name.
  const resetCmd = match
    ? `DELETE FROM insurance_prices WHERE period=${match[1]}`
    : `DELETE FROM ${f.replace(/^\d+_/, "").replace(/\.sql$/, "")}`;

  let loaded = false;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const ok =
      wranglerTry(d1(["--command", resetCmd])) &&
      wranglerTry(d1(["--file", path.join(SQL_DIR, f)]));
    if (ok) {
      loaded = true;
      break;
    }
    if (attempt < MAX_ATTEMPTS) {
      console.log(`  ⟳ ${f} attempt ${attempt} failed — re-resetting + retrying in ${RETRY_DELAY_MS / 1000}s`);
      sleepSync(RETRY_DELAY_MS);
    }
  }
  if (!loaded) throw new Error(`failed to load ${f} after ${MAX_ATTEMPTS} attempts`);
  console.log(`  ${f} ✓`);
}
console.log("done");
