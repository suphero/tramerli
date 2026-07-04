// @vitest-environment node
import { describe, it, expect } from "vitest";
import { STAT_PAGES, STAT_SLUGS, getStatPage } from "@/lib/stats-pages";

describe("stat pages config", () => {
  it("has 3 pages with unique slugs and metrics", () => {
    expect(STAT_PAGES).toHaveLength(3);
    expect(new Set(STAT_SLUGS).size).toBe(3);
    expect(new Set(STAT_PAGES.map((p) => p.metric)).size).toBe(3);
  });

  it("kaydi-silinen sayfası kayit_silinen metriğine bağlı ve kapsamı açıklıyor", () => {
    const p = getStatPage("kaydi-silinen")!;
    expect(p.metric).toBe("kayit_silinen");
    expect(p.h1).toBe("Türkiye'de aylık kaydı silinen araç istatistikleri");
    expect(p.intro).toContain("hurdaya ayırma");
    expect(p.shortLabel).toBe("Kaydı silinen");
  });
});
