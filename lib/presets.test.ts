import { describe, it, expect } from "vitest";
import { FINDER_PRESETS, PRESET_SLUGS, getPreset } from "@/lib/presets";

describe("finder presets", () => {
  it("has 4 presets with unique slugs and valid sorts", () => {
    expect(FINDER_PRESETS).toHaveLength(4);
    expect(new Set(PRESET_SLUGS).size).toBe(4);
    const sorts = new Set(["retention_desc", "retention_asc", "price_desc", "price_asc"]);
    for (const p of FINDER_PRESETS) expect(sorts.has(p.sort)).toBe(true);
  });
  it("resolves a known slug and rejects unknown", () => {
    expect(getPreset("reel-degerini-koruyan-araclar")?.sort).toBe("retention_desc");
    expect(getPreset("nope")).toBeUndefined();
  });
});
