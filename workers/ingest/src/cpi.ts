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

// Append-only: a settled month's genel-TÜFE is final, so existing periods are
// NEVER overwritten (DO NOTHING) — only genuinely new months are inserted. This
// protects already-ingested inflation data from being clobbered by the daily
// refetch window (or a transient bad EVDS response).
export async function upsertCpi(db: D1Database, rows: CpiRow[]): Promise<void> {
  if (rows.length === 0) return;
  const stmts = rows.map((r) =>
    db.prepare("INSERT INTO cpi_index (period, idx) VALUES (?, ?) ON CONFLICT (period) DO NOTHING")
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
