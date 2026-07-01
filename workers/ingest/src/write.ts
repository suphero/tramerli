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
