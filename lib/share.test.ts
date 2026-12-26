// @vitest-environment node
import { describe, it, expect, vi, afterEach } from "vitest";
import { parseTramerParams, serializeTramerParams, clampTramersToVehicleYear, MAX_URL_TRAMERS } from "@/lib/share";

describe("parseTramerParams", () => {
  it("parses a single valid t value", () => {
    expect(parseTramerParams("2024-01-15:50000")).toEqual([{ date: "2024-01-15", amount: 50000 }]);
  });
  it("parses multiple values and skips invalid ones silently", () => {
    expect(
      parseTramerParams(["2024-01-15:50000", "junk", "2026-13-01:5", "2025-03-01:0", "2024-02-01:-5", "2024-02-01:1.5"])
    ).toEqual([
      { date: "2024-01-15", amount: 50000 },
      { date: "2025-03-01", amount: 0 },
    ]);
  });
  it("returns [] for undefined/null/empty", () => {
    expect(parseTramerParams(undefined)).toEqual([]);
    expect(parseTramerParams(null)).toEqual([]);
    expect(parseTramerParams([])).toEqual([]);
  });
  it("caps at MAX_URL_TRAMERS, keeping the first 10", () => {
    const vals = Array.from({ length: 15 }, (_, i) => `2024-01-0${(i % 9) + 1}:${i + 1}`);
    const out = parseTramerParams(vals);
    expect(out).toHaveLength(MAX_URL_TRAMERS);
    expect(out[0].amount).toBe(1);
  });
});

describe("serializeTramerParams", () => {
  it("round-trips through parse", () => {
    const tramers = [{ date: "2024-01-15", amount: 50000 }, { date: "2025-03-01", amount: 20000 }];
    const qs = new URLSearchParams(serializeTramerParams(tramers));
    expect(parseTramerParams(qs.getAll("t"))).toEqual(tramers);
  });
  it("returns empty string for no tramers", () => {
    expect(serializeTramerParams([])).toBe("");
  });
});

describe("clampTramersToVehicleYear", () => {
  it("drops records dated before the vehicle year", () => {
    const tramers = [{ date: "2015-06-01", amount: 50000 }, { date: "2020-01-01", amount: 10000 }];
    expect(clampTramersToVehicleYear(tramers, 2020, 2026)).toEqual([{ date: "2020-01-01", amount: 10000 }]);
  });
  it("drops records dated after maxYear", () => {
    const tramers = [{ date: "2020-01-01", amount: 10000 }, { date: "2099-01-01", amount: 5000 }];
    expect(clampTramersToVehicleYear(tramers, 2020, 2026)).toEqual([{ date: "2020-01-01", amount: 10000 }]);
  });
  it("keeps records within [vehicleYear, maxYear]", () => {
    const tramers = [{ date: "2020-01-01", amount: 10000 }, { date: "2026-06-01", amount: 2000 }];
    expect(clampTramersToVehicleYear(tramers, 2020, 2026)).toEqual(tramers);
  });
  it("returns [] for [] in", () => {
    expect(clampTramersToVehicleYear([], 2020, 2026)).toEqual([]);
  });
  describe("maxYear verilmezse İstanbul'un yılı", () => {
    afterEach(() => { vi.useRealTimers(); });
    const tramers = [{ date: "2026-12-01", amount: 1 }, { date: "2027-01-01", amount: 2 }, { date: "2028-01-01", amount: 3 }];
    it.each([
      ["yılbaşından hemen önce 2026", Date.UTC(2026, 11, 31, 21) - 1, 1],
      ["yılbaşında 2027", Date.UTC(2026, 11, 31, 21), 2],
    ])("%s", (_ad, now, kept) => {
      vi.useFakeTimers({ toFake: ["Date"], now });
      expect(clampTramersToVehicleYear(tramers, 2020)).toEqual(tramers.slice(0, kept));
    });
  });
});
