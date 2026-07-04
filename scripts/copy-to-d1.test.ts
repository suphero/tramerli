// @vitest-environment node
import { describe, it, expect } from "vitest";
import { fieldToSqlLiteral, tsvToInserts } from "./copy-to-d1.mjs";

describe("fieldToSqlLiteral", () => {
  it("maps \\N to NULL", () => {
    expect(fieldToSqlLiteral("\\N")).toBe("NULL");
  });
  it("leaves integers unquoted", () => {
    expect(fieldToSqlLiteral("2026")).toBe("2026");
    expect(fieldToSqlLiteral("-5")).toBe("-5");
  });
  it("leaves decimals unquoted", () => {
    expect(fieldToSqlLiteral("1350.0")).toBe("1350.0");
  });
  it("quotes text and doubles single quotes", () => {
    expect(fieldToSqlLiteral("O'CONNOR")).toBe("'O''CONNOR'");
  });
  it("quotes date-like text (dashes are not numeric)", () => {
    expect(fieldToSqlLiteral("2026-06-01")).toBe("'2026-06-01'");
  });
  it("unescapes COPY backslash sequences before quoting", () => {
    expect(fieldToSqlLiteral("a\\tb")).toBe("'a\tb'");
  });
});

describe("tsvToInserts", () => {
  it("builds one multi-row INSERT", () => {
    const tsv = "2026\t31\n2026\t32";
    expect(tsvToInserts("brand_years", ["year", "brand_code"], tsv)).toBe(
      "INSERT INTO brand_years (year, brand_code) VALUES\n(2026, 31),\n(2026, 32);"
    );
  });
  it("chunks rows by chunkSize", () => {
    const tsv = "1\n2\n3";
    const sql = tsvToInserts("years", ["year"], tsv, { chunkSize: 2 });
    expect(sql.match(/INSERT INTO/g)).toHaveLength(2);
  });
  it("ignores trailing blank lines and always emits the column list", () => {
    expect(tsvToInserts("years", ["year"], "1\n2\n")).toBe(
      "INSERT INTO years (year) VALUES\n(1),\n(2);"
    );
  });
  it("returns empty string for empty input", () => {
    expect(tsvToInserts("years", ["year"], "")).toBe("");
  });
});
