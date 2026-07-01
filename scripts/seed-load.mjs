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
