// @vitest-environment node
import { describe, it, expect } from "vitest";
import { FINDER_PRESETS, PRESET_SLUGS, getPreset, getBasisSwitch } from "@/lib/presets";

const ALL_SORTS = new Set([
  "retention_desc",
  "retention_asc",
  "price_desc",
  "price_asc",
  "age_drop_min",
  "age_drop_max",
]);

describe("finder presets", () => {
  it("has 10 presets with unique slugs and valid sorts", () => {
    expect(FINDER_PRESETS).toHaveLength(10);
    expect(new Set(PRESET_SLUGS).size).toBe(10);
    for (const p of FINDER_PRESETS) expect(ALL_SORTS.has(p.sort)).toBe(true);
  });

  it("resolves a known slug and rejects unknown", () => {
    expect(getPreset("reel-degerini-koruyan-araclar")?.sort).toBe("retention_desc");
    expect(getPreset("nope")).toBeUndefined();
  });

  it("defines the 4 age (yas) presets with the correct slug/sort/level", () => {
    const cases: { slug: string; sort: "age_drop_min" | "age_drop_max"; level: "model" | "marka" }[] = [
      { slug: "yasa-gore-deger-kaybi-en-dusuk-araclar", sort: "age_drop_min", level: "model" },
      { slug: "yasa-gore-deger-kaybi-en-yuksek-araclar", sort: "age_drop_max", level: "model" },
      { slug: "yasa-gore-deger-kaybi-en-dusuk-markalar", sort: "age_drop_min", level: "marka" },
      { slug: "yasa-gore-deger-kaybi-en-yuksek-markalar", sort: "age_drop_max", level: "marka" },
    ];
    for (const c of cases) {
      const p = getPreset(c.slug);
      expect(p).toBeDefined();
      expect(p?.axis).toBe("yas");
      expect(p?.sort).toBe(c.sort);
      expect(p?.level).toBe(c.level);
    }
  });

  it("pins the age presets' copy verbatim (title/h1/menuTitle)", () => {
    expect(getPreset("yasa-gore-deger-kaybi-en-dusuk-araclar")?.title).toBe(
      "Yaşa Göre Değer Kaybı En Düşük Araçlar | Tramerli"
    );
    expect(getPreset("yasa-gore-deger-kaybi-en-dusuk-araclar")?.h1).toBe(
      "Yaşa göre değer kaybı en düşük araçlar"
    );
    expect(getPreset("yasa-gore-deger-kaybi-en-yuksek-markalar")?.menuTitle).toBe(
      "Yaşa göre değer kaybı en yüksek markalar"
    );
  });

  it("marka-level intros note the >=3 model pair threshold", () => {
    for (const slug of ["yasa-gore-deger-kaybi-en-dusuk-markalar", "yasa-gore-deger-kaybi-en-yuksek-markalar"]) {
      expect(getPreset(slug)?.intro).toContain("En az 3 modeli karşılaştırılabilen markalar");
    }
  });

  it("marka intro'ları yöne göre farklılaşır (spec 3c69db5)", () => {
    expect(getPreset("yasa-gore-deger-kaybi-en-dusuk-markalar")?.intro).toContain(
      "Aşağıdaki markaların modelleri yaş farkından en az etkilenenler."
    );
    expect(getPreset("yasa-gore-deger-kaybi-en-yuksek-markalar")?.intro).toContain(
      "Aşağıdaki markalarda yaş farkı değeri en hızlı eritiyor."
    );
  });

  it("cross-links the reel presets to the yas family via crossRef", () => {
    expect(getPreset("reel-degerini-koruyan-araclar")?.crossRef?.slug).toBe(
      "yasa-gore-deger-kaybi-en-dusuk-araclar"
    );
    expect(getPreset("reel-deger-kaybeden-araclar")?.crossRef?.slug).toBe(
      "yasa-gore-deger-kaybi-en-yuksek-araclar"
    );
  });

  it("cross-links the age presets back to the reel family via crossRef", () => {
    expect(getPreset("yasa-gore-deger-kaybi-en-dusuk-araclar")?.crossRef?.slug).toBe(
      "reel-degerini-koruyan-araclar"
    );
    expect(getPreset("yasa-gore-deger-kaybi-en-yuksek-araclar")?.crossRef?.slug).toBe(
      "reel-deger-kaybeden-araclar"
    );
  });

  it("USD koruyan preset'i usd basis + doğru sort taşır", () => {
    const p = getPreset("dolar-bazinda-deger-koruyan-araclar");
    expect(p?.basis).toBe("usd");
    expect(p?.sort).toBe("retention_desc");
    expect(p?.axis).toBe("reel");
  });

  it("getBasisSwitch koruyan grubunda 2 seçenek, aktif işaretli", () => {
    const sw = getBasisSwitch("reel-degerini-koruyan-araclar");
    expect(sw?.map((o) => o.basis)).toEqual(["enflasyon", "usd"]);
    expect(sw?.find((o) => o.basis === "enflasyon")?.active).toBe(true);
    expect(sw?.find((o) => o.basis === "usd")?.slug).toBe("dolar-bazinda-deger-koruyan-araclar");
  });

  it("getBasisSwitch reel-olmayan slug'da null", () => {
    expect(getBasisSwitch("en-yuksek-degerli-araclar")).toBeNull();
  });
});
