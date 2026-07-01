import { describe, it, expect } from "vitest";
import { parseTramerParams, serializeTramerParams, MAX_URL_TRAMERS } from "@/lib/share";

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
