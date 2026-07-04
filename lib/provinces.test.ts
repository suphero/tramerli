// @vitest-environment node
import { describe, it, expect } from "vitest";
import { PROVINCES, provinceBySlug, provinceByCode } from "@/lib/provinces";
import { PROVINCE_PATHS } from "@/components/turkey-map-paths";

describe("PROVINCES", () => {
  it("has 81 entries", () => {
    expect(PROVINCES).toHaveLength(81);
  });

  it("has 81 unique slugs", () => {
    const slugs = new Set(PROVINCES.map((p) => p.slug));
    expect(slugs.size).toBe(81);
  });

  it("has 81 unique codes", () => {
    const codes = new Set(PROVINCES.map((p) => p.code));
    expect(codes.size).toBe(81);
  });

  it("maps istanbul -> TR100", () => {
    const istanbul = provinceBySlug.get("istanbul");
    expect(istanbul).toBeDefined();
    expect(istanbul?.code).toBe("TR100");
    expect(istanbul?.name).toBe("İstanbul");
  });

  it("slugifies Turkish-character province names correctly", () => {
    expect(provinceBySlug.get("sanliurfa")?.name).toBe("Şanlıurfa");
    expect(provinceBySlug.get("kahramanmaras")?.name).toBe("Kahramanmaraş");
    expect(provinceBySlug.get("izmir")?.name).toBe("İzmir");
  });

  it("provinceByCode round-trips every province", () => {
    for (const p of PROVINCES) {
      expect(provinceByCode.get(p.code)).toEqual(p);
    }
  });

  it("is sorted by name using tr-TR collation", () => {
    const names = PROVINCES.map((p) => p.name);
    const sorted = [...names].sort((a, b) => a.localeCompare(b, "tr-TR"));
    expect(names).toEqual(sorted);
  });

  it("orders Çanakkale before Çorum (tr-TR collation pin)", () => {
    const canakkaleIdx = PROVINCES.findIndex((p) => p.name === "Çanakkale");
    const corumIdx = PROVINCES.findIndex((p) => p.name === "Çorum");
    expect(canakkaleIdx).toBeGreaterThanOrEqual(0);
    expect(corumIdx).toBeGreaterThanOrEqual(0);
    expect(canakkaleIdx).toBeLessThan(corumIdx);
  });

  it("has the exact same code set as Task 1's PROVINCE_PATHS (two-source consistency)", () => {
    const provinceCodes = new Set(PROVINCES.map((p) => p.code));
    const pathCodes = new Set(PROVINCE_PATHS.map((p) => p.code));
    expect(provinceCodes).toEqual(pathCodes);
    expect(PROVINCE_PATHS).toHaveLength(81);
  });
});
