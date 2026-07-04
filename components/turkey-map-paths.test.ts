// @vitest-environment node
import { describe, it, expect } from "vitest";
import { PROVINCE_PATHS, TURKEY_MAP_VIEWBOX } from "@/components/turkey-map-paths";

describe("turkey-map-paths", () => {
  it("has exactly 81 provinces", () => {
    expect(PROVINCE_PATHS).toHaveLength(81);
  });

  it("has 81 unique TÜİK REF_AREA codes", () => {
    const codes = PROVINCE_PATHS.map((p) => p.code);
    expect(new Set(codes).size).toBe(81);
  });

  it("includes İstanbul as TR100", () => {
    const istanbul = PROVINCE_PATHS.find((p) => p.code === "TR100");
    expect(istanbul).toBeDefined();
    expect(istanbul?.name).toBe("İstanbul");
  });

  it("every province has a non-empty `d` path starting with M and ending with Z", () => {
    for (const province of PROVINCE_PATHS) {
      expect(province.d.length).toBeGreaterThan(0);
      expect(province.d.startsWith("M")).toBe(true);
      expect(province.d.endsWith("Z")).toBe(true);
    }
  });

  it("every province has a non-empty name", () => {
    for (const province of PROVINCE_PATHS) {
      expect(province.name.trim().length).toBeGreaterThan(0);
    }
  });

  it("every code matches the TR<digits/letters> REF_AREA shape", () => {
    for (const province of PROVINCE_PATHS) {
      expect(province.code).toMatch(/^TR[0-9A-Z]{2,3}$/);
    }
  });

  it("exports the expected viewBox", () => {
    expect(TURKEY_MAP_VIEWBOX).toBe("0 0 1000 420");
  });
});
