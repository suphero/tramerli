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
