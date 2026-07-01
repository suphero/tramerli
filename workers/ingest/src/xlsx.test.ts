import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { parsePrice, recordsFromWorkbook } from "./xlsx";

describe("parsePrice", () => {
  it("strips thousand separators/spaces to whole TRY", () => {
    expect(parsePrice("381.938")).toBe(381938);
    expect(parsePrice("381938")).toBe(381938);
    expect(parsePrice("  1 234 ")).toBe(1234);
    expect(parsePrice("")).toBe(0);
    expect(parsePrice("abc")).toBe(0);
  });
});

describe("recordsFromWorkbook", () => {
  it("reads the TSB layout (header row 2, year cols from index 4, data from row 3)", () => {
    const aoa = [
      ["TSB Kasko Değer Listesi", "", "", "", "", ""],   // row 1 (title, ignored)
      ["Marka Kod", "Model Kod", "Marka", "Model", "2020", "2021"], // row 2 header
      ["3", "143", "Ford", "Focus", "100.000", "0"],     // row 3 data
      ["3", "200", "Ford", "Fiesta", "0", "90.000"],     // row 4 data
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

    const recs = recordsFromWorkbook(buf);
    expect(recs).toEqual([
      { brandCode: 3, brandName: "Ford", modelCode: 143, modelName: "Focus", year: 2020, price: 100000 },
      { brandCode: 3, brandName: "Ford", modelCode: 200, modelName: "Fiesta", year: 2021, price: 90000 },
    ]);
  });
});
