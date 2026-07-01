// Port of internal/excel/reader.go using SheetJS.
import * as XLSX from "xlsx";

export type VRecord = {
  brandCode: number; brandName: string; modelCode: number; modelName: string; year: number; price: number;
};

const COL_BRAND_CODE = 0, COL_MODEL_CODE = 1, COL_BRAND_NAME = 2, COL_MODEL_NAME = 3, FIRST_YEAR_COL = 4;

export function parsePrice(s: string): number {
  s = (s ?? "").trim();
  if (s === "") return 0;
  s = s.replace(/\./g, "").replace(/,/g, "").replace(/ /g, "");
  const n = Number.parseInt(s, 10);
  return Number.isNaN(n) ? 0 : n;
}

function cell(row: string[], i: number): string {
  return i < row.length ? String(row[i] ?? "").trim() : "";
}
function intCell(row: string[], i: number): number | null {
  const n = Number.parseInt(cell(row, i), 10);
  return Number.isNaN(n) ? null : n;
}

export function recordsFromWorkbook(bytes: ArrayBuffer): VRecord[] {
  const wb = XLSX.read(bytes, { type: "array" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error("xlsx: no sheets");
  const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[sheetName], {
    header: 1, raw: false, defval: "",
  });
  if (rows.length < 3) throw new Error("xlsx: too few rows");

  const header = rows[1];
  const years: number[] = [];
  for (let c = 0; c < header.length; c++) {
    years[c] = c >= FIRST_YEAR_COL ? Number.parseInt(cell(header, c), 10) || 0 : 0;
  }

  const out: VRecord[] = [];
  for (let r = 2; r < rows.length; r++) {
    const row = rows[r];
    if (row.length <= FIRST_YEAR_COL) continue;
    const brandCode = intCell(row, COL_BRAND_CODE);
    const modelCode = intCell(row, COL_MODEL_CODE);
    if (brandCode === null || modelCode === null) continue;
    const brandName = cell(row, COL_BRAND_NAME);
    const modelName = cell(row, COL_MODEL_NAME);
    for (let c = FIRST_YEAR_COL; c < row.length && c < years.length; c++) {
      if (years[c] === 0) continue;
      const price = parsePrice(cell(row, c));
      if (price === 0) continue;
      out.push({ brandCode, brandName, modelCode, modelName, year: years[c], price });
    }
  }
  return out;
}
