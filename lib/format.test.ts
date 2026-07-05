// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  formatCurrency,
  formatPercent,
  formatPriceValidity,
  formatMonthYear,
  isPriceStale,
  formatSignedPercent,
  formatPeriod,
  formatNumber,
  formatDecimal1,
  formatUsd,
} from "@/lib/format";

// Intl can emit narrow/non-breaking spaces; normalize before asserting.
const norm = (s: string) => s.replace(/\s/g, " ");

describe("formatDecimal1", () => {
  it("tek ondalık tr-TR (virgül ayracı)", () => {
    expect(formatDecimal1(14.32)).toBe("14,3");
    expect(formatDecimal1(7.5)).toBe("7,5");
    expect(formatDecimal1(10)).toBe("10,0");
  });
});

describe("formatCurrency", () => {
  it("formats whole TRY with no decimals", () => {
    // Non-breaking spaces are used by Intl; normalize before asserting.
    expect(formatCurrency(381938).replace(/ /g, " ")).toBe("₺381.938");
  });
  it("formats zero", () => {
    expect(formatCurrency(0).replace(/ /g, " ")).toBe("₺0");
  });
});

describe("formatPercent", () => {
  it("formats a ratio as tr-TR percent with one decimal", () => {
    expect(formatPercent(0.2562).replace(/ /g, " ")).toBe("%25,6");
  });
  it("formats zero", () => {
    expect(formatPercent(0).replace(/ /g, " ")).toBe("%0");
  });
});

describe("formatPriceValidity", () => {
  it("renders a half-open window as an inclusive Turkish range", () => {
    // valid_to is exclusive (1 July) → inclusive end is 30 June.
    expect(norm(formatPriceValidity("2026-06-01", "2026-07-01"))).toBe(
      "1 Haziran 2026 – 30 Haziran 2026 için geçerli"
    );
  });
  it("handles windows that cross a year boundary", () => {
    expect(norm(formatPriceValidity("2025-12-01", "2026-01-01"))).toBe(
      "1 Aralık 2025 – 31 Aralık 2025 için geçerli"
    );
  });
});

describe("formatMonthYear", () => {
  it("formats a date as the Turkish month and year", () => {
    expect(norm(formatMonthYear("2026-03-01"))).toBe("Mart 2026");
  });
});

// --- Spec for YOUR contribution: isPriceStale -----------------------------
// These describe the behavior the card needs. They will FAIL until you
// implement the staleness rule in lib/format.ts. Make them pass.
describe("isPriceStale", () => {
  it("is NOT stale while today is still inside the validity window", () => {
    // Window 2026-06-01 .. 2026-07-01 (exclusive); today is mid-June.
    expect(isPriceStale("2026-07-01", new Date(2026, 5, 25))).toBe(false);
  });
  it("is stale once the window has fully elapsed", () => {
    // Latest data is March (window ended 2026-04-01) but today is late June.
    expect(isPriceStale("2026-04-01", new Date(2026, 5, 25))).toBe(true);
  });
});

describe("formatSignedPercent", () => {
  it("prefixes sign and formats magnitude", () => {
    expect(formatSignedPercent(0.096)).toBe("+%9,60");
    expect(formatSignedPercent(-0.007)).toBe("−%0,70");
  });
});

describe("formatPeriod", () => {
  it("renders a YYYYMM as Turkish month-year", () => {
    expect(formatPeriod(202505)).toBe("Mayıs 2025");
  });
});

describe("formatNumber", () => {
  it("formats counts with tr-TR grouping", () => {
    expect(formatNumber(159623)).toBe("159.623");
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(1024)).toBe("1.024");
  });
});

it("formatSignedPercent: her zaman 2 basamak (x,xx)", () => {
  expect(formatSignedPercent(-0.0025)).toBe("−%0,25");
  expect(formatSignedPercent(-0.0004)).toBe("−%0,04");
  expect(formatSignedPercent(0.0091)).toBe("+%0,91");
  expect(formatSignedPercent(-0.2)).toBe("−%20,00");
  expect(formatSignedPercent(-0.123)).toBe("−%12,30");
});

describe("formatUsd", () => {
  it("formats whole USD as $12.500 (tr grouping)", () => {
    expect(formatUsd(12500)).toBe("$12.500");
  });
});
