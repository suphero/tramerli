// @vitest-environment node
import { describe, it, expect } from "vitest";
import { calculate, calculateSeries } from "@/lib/calc";

describe("calculate", () => {
  it("computes ratio, tramer and value with rounding", () => {
    const r = calculate(100000, [{ priceAtDate: 200000, amount: 20000 }]);
    expect(r.totalRatio).toBeCloseTo(0.1, 10);
    expect(r.currentTramer).toBe(10000);
    expect(r.valueWithTramer).toBe(90000);
    expect(r.warnings).toEqual([]);
  });
  it("skips a tramer with no valid price and warns", () => {
    const r = calculate(100000, [{ priceAtDate: 0, amount: 5000 }]);
    expect(r.totalRatio).toBe(0);
    expect(r.warnings).toHaveLength(1);
  });
  it("clamps ratio over 100% and warns", () => {
    const r = calculate(100000, [{ priceAtDate: 100000, amount: 150000 }]);
    expect(r.totalRatio).toBe(1);
    expect(r.currentTramer).toBe(100000);
    expect(r.valueWithTramer).toBe(0);
    expect(r.warnings).toHaveLength(1);
  });
  it("clamps a negative total ratio to 0 and warns — value never exceeds current price", () => {
    const r = calculate(100000, [{ priceAtDate: 100000, amount: -50000 }]);
    expect(r.totalRatio).toBe(0);
    expect(r.currentTramer).toBe(0);
    expect(r.valueWithTramer).toBe(100000);
    expect(r.warnings).toHaveLength(1);
  });
});

describe("calculateSeries", () => {
  const history = [
    { period: "2024-01-01", price: 100, validTo: "2024-02-01" },
    { period: "2024-02-01", price: 120, validTo: "2024-03-01" },
  ];
  it("applies a tramer from the month it occurred; last month is unbounded", () => {
    const s = calculateSeries(history, [{ date: "2024-02-15", priceAtDate: 100, amount: 50 }]);
    // Jan: tramer (2024-02-15) not < 2024-02-01 → no effect. Feb is last → counts.
    expect(s[0]).toEqual({ period: "2024-01-01", tramersiz: 100, tramerli: 100 });
    expect(s[1]).toEqual({ period: "2024-02-01", tramersiz: 120, tramerli: 60 });
  });
  it("clamps a negative ratio to 0 — tramerli never exceeds tramersiz", () => {
    const s = calculateSeries(history, [{ date: "2024-01-15", priceAtDate: 100, amount: -50 }]);
    expect(s[0]).toEqual({ period: "2024-01-01", tramersiz: 100, tramerli: 100 });
    expect(s[1]).toEqual({ period: "2024-02-01", tramersiz: 120, tramerli: 120 });
  });
});
