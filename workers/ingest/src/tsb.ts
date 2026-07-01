// Port of internal/dataupdate + internal/excel/filename. Pure, IO-free.
export type Target = { year: number; month: number; queryYear: number; queryMonthId: number };
export type FileInfo = { year: number; month: number; revision: number; path: string };

export function recentTargets(year: number, month: number, n: number): Target[] {
  const out: Target[] = [];
  let y = year, m = month;
  for (let i = 0; i < n; i++) {
    let qy = y, qm = m + 1;
    if (qm > 12) { qy = y + 1; qm = 1; }
    out.push({ year: y, month: m, queryYear: qy, queryMonthId: qm });
    m -= 1;
    if (m < 1) { m = 12; y -= 1; }
  }
  return out;
}

export function parseArchivePath(body: string): string | null {
  let s = body.trim();
  if (s === "" || s.toLowerCase() === "null") return null;
  s = s.replace(/^"+|"+$/g, "");
  if (s === "" || s.toLowerCase() === "null") return null;
  return s;
}

const FILE_RE = /^(\d{4})(\d{2})R(\d+)$/;
export function parseFileName(path: string): FileInfo | null {
  const base = path.split("/").pop()!.replace(/\.[^.]*$/, "");
  const m = FILE_RE.exec(base);
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), revision = Number(m[3]);
  if (month < 1 || month > 12) return null;
  return { year, month, revision, path };
}

export function selectLatestRevisions(files: FileInfo[]): FileInfo[] {
  const best = new Map<string, FileInfo>();
  for (const f of files) {
    const key = `${f.year}|${f.month}`;
    const cur = best.get(key);
    if (!cur || f.revision > cur.revision) best.set(key, f);
  }
  return [...best.values()].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
}

export function archiveUrl(base: string, t: Target): string {
  return `${base}/InsuranceData/GetInsuranceDataArchiveFile?Year=${t.queryYear}&MonthId=${t.queryMonthId}`;
}
