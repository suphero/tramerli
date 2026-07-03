import { describe, it, expect } from "vitest";
import { TUIK_BRAND_NAMES, brandName } from "@/lib/tuik-brand-names";

describe("TUIK_BRAND_NAMES", () => {
  it("has exactly 58 entries (56 real brands + _O + _T) — TÜİK listeye marka eklenirse kırılır", () => {
    expect(TUIK_BRAND_NAMES).toHaveLength(58);
  });

  it("has 58 unique codes", () => {
    const codes = new Set(TUIK_BRAND_NAMES.map((b) => b.code));
    expect(codes.size).toBe(58);
  });

  it("pins BMW's code", () => {
    expect(brandName("12640")).toBe("BMW");
  });

  it("pins the special codes' Turkish labels", () => {
    expect(brandName("_T")).toBe("Toplam");
    expect(brandName("_O")).toBe("Diğer");
  });

  it("brandName falls back to the raw code for an unknown code (no crash)", () => {
    expect(brandName("99999")).toBe("99999");
  });
});
