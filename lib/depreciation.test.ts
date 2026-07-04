// @vitest-environment node
import { describe, it, expect } from "vitest";
import { medianByYear, yearlyDrops, avgYearlyDrop, median } from "@/lib/depreciation";

describe("medianByYear", () => {
  it("computes per-year median (odd/even counts) sorted by year", () => {
    const rows = [
      { year: 2025, price: 100 }, { year: 2025, price: 300 }, { year: 2025, price: 200 },
      { year: 2026, price: 10 }, { year: 2026, price: 30 },
    ];
    expect(medianByYear(rows)).toEqual([
      { year: 2025, price: 200 },
      { year: 2026, price: 20 },
    ]);
  });
  it("empty → empty", () => expect(medianByYear([])).toEqual([]));
});

describe("yearlyDrops (yaşlanma yönü: eski − yeni)", () => {
  it("builds consecutive pairs with negative amounts on loss", () => {
    const s = [{ year: 2024, price: 600_000 }, { year: 2025, price: 800_000 }, { year: 2026, price: 1_000_000 }];
    expect(yearlyDrops(s)).toEqual([
      { newerYear: 2025, olderYear: 2024, amount: -200_000, ratio: -0.25 },
      { newerYear: 2026, olderYear: 2025, amount: -200_000, ratio: -0.2 },
    ]);
  });
  it("gap years produce no pair", () => {
    const s = [{ year: 2022, price: 500 }, { year: 2025, price: 900 }, { year: 2026, price: 1000 }];
    expect(yearlyDrops(s)).toEqual([
      { newerYear: 2026, olderYear: 2025, amount: -100, ratio: -0.1 },
    ]);
  });
  it("fewer than 2 points → empty", () => expect(yearlyDrops([{ year: 2026, price: 1 }])).toEqual([]));
});

describe("avgYearlyDrop", () => {
  it("averages pair amounts and ratios", () => {
    const s = [{ year: 2024, price: 600_000 }, { year: 2025, price: 800_000 }, { year: 2026, price: 1_000_000 }];
    expect(avgYearlyDrop(s)).toEqual({ amount: -200_000, ratio: -0.225 });
  });
  it("no pairs → null", () => expect(avgYearlyDrop([{ year: 2026, price: 1 }])).toBeNull());
});

describe("median", () => {
  it("odd/even", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
