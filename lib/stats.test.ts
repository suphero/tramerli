// @vitest-environment node
import { describe, it, expect } from "vitest";
import { summarizeStats } from "@/lib/stats";

const s = (rows: [number, number][]) => rows.map(([period, value]) => ({ period, value }));

describe("summarizeStats", () => {
  it("returns latest with MoM and YoY when both anchors exist", () => {
    const out = summarizeStats(s([[202505, 210295], [202604, 182034], [202605, 159623]]));
    expect(out.latest).toEqual({ period: 202605, value: 159623 });
    expect(out.mom).toBeCloseTo(159623 / 182034 - 1, 10);
    expect(out.yoy).toBeCloseTo(159623 / 210295 - 1, 10);
  });
  it("mom is null when the previous month is missing (gap)", () => {
    const out = summarizeStats(s([[202603, 100], [202605, 120]]));
    expect(out.mom).toBeNull();
  });
  it("yoy handles the January wrap (202601 → 202501)", () => {
    const out = summarizeStats(s([[202501, 100], [202512, 110], [202601, 130]]));
    expect(out.mom).toBeCloseTo(130 / 110 - 1, 10);
    expect(out.yoy).toBeCloseTo(130 / 100 - 1, 10);
  });
  it("empty series → all null", () => {
    expect(summarizeStats([])).toEqual({ latest: null, mom: null, yoy: null });
  });
});
