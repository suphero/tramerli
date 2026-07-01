import { describe, it, expect } from "vitest";
import { recentTargets, parseArchivePath, parseFileName, selectLatestRevisions } from "./tsb";

describe("recentTargets", () => {
  it("maps MonthId = month + 1 and rolls December to next year", () => {
    const t = recentTargets(2026, 6, 2);
    expect(t[0]).toEqual({ year: 2026, month: 6, queryYear: 2026, queryMonthId: 7 });
    expect(t[1]).toEqual({ year: 2026, month: 5, queryYear: 2026, queryMonthId: 6 });
    expect(recentTargets(2026, 12, 1)[0]).toEqual({ year: 2026, month: 12, queryYear: 2027, queryMonthId: 1 });
  });
});

describe("parseArchivePath", () => {
  it("extracts a quoted path", () => {
    expect(parseArchivePath('"/content/InsuranceExcelFiles/202606R2.xlsx"')).toBe("/content/InsuranceExcelFiles/202606R2.xlsx");
  });
  it("returns null for null/empty", () => {
    expect(parseArchivePath("null")).toBeNull();
    expect(parseArchivePath("")).toBeNull();
    expect(parseArchivePath('""')).toBeNull();
  });
});

describe("parseFileName", () => {
  it("parses YYYYMMR<rev>", () => {
    expect(parseFileName("/x/202411R4.xlsx")).toEqual({ year: 2024, month: 11, revision: 4, path: "/x/202411R4.xlsx" });
  });
  it("rejects a bad month and non-matching names", () => {
    expect(parseFileName("/x/202413R1.xlsx")).toBeNull();
    expect(parseFileName("/x/foo.xlsx")).toBeNull();
  });
});

describe("selectLatestRevisions", () => {
  it("keeps highest revision per (year,month), chronological", () => {
    const out = selectLatestRevisions([
      { year: 2024, month: 5, revision: 1, path: "a" },
      { year: 2024, month: 5, revision: 3, path: "b" },
      { year: 2024, month: 4, revision: 2, path: "c" },
    ]);
    expect(out.map((f) => [f.year, f.month, f.revision])).toEqual([[2024, 4, 2], [2024, 5, 3]]);
  });
});
