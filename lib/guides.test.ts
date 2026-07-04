// @vitest-environment node
import { describe, it, expect } from "vitest";
import { GUIDES, GUIDE_SLUGS, getGuide } from "@/lib/guides";

describe("guides", () => {
  it("has 8 guides with unique, non-empty slugs", () => {
    expect(GUIDES.length).toBe(8);
    const slugs = GUIDES.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(8);
    slugs.forEach((s) => expect(s).toMatch(/^[a-z0-9-]+$/));
    expect(GUIDE_SLUGS).toEqual(slugs);
  });

  it("every guide has required, populated fields", () => {
    for (const g of GUIDES) {
      expect(g.title.length).toBeGreaterThan(10);
      expect(g.h1.length).toBeGreaterThan(5);
      expect(g.description.length).toBeGreaterThan(20);
      expect(g.intro.length).toBeGreaterThan(20);
      expect(g.sections.length).toBeGreaterThanOrEqual(1);
      g.sections.forEach((s) => {
        expect(s.body.length).toBeGreaterThanOrEqual(1);
        s.body.forEach((p) => expect(p.trim().length).toBeGreaterThan(0));
      });
      expect(g.faq.length).toBeGreaterThanOrEqual(2);
      expect(g.cta.lead.length).toBeGreaterThan(10);
      expect(g.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("related slugs point to real guides (no broken internal links)", () => {
    for (const g of GUIDES) {
      for (const slug of g.related) {
        expect(getGuide(slug), `${g.slug} -> ${slug}`).toBeDefined();
        expect(slug).not.toBe(g.slug); // kendine link yok
      }
    }
  });

  it("includes the two new bridge guides", () => {
    expect(getGuide("tramer-kac-yil-tutulur")).toBeDefined();
    expect(getGuide("agir-hasar-pert-nedir")).toBeDefined();
  });

  it("getGuide returns undefined for unknown slug", () => {
    expect(getGuide("yok-boyle-bir-sey")).toBeUndefined();
  });
});

it("köprü rehberi iki kavramı ayırır ve tazminat hesaplamadığımızı söyler", () => {
  const g = GUIDES.find((x) => x.slug === "arac-deger-kaybi")!;
  expect(g.h1).toBe("Araç değer kaybı: tazminat mı, piyasa değeri mi?");
  expect(g.sections.some((sec) => sec.body.some((b) => b.includes("Tramerli, tazminat hesaplamaz")))).toBe(true);
  expect(g.faq.some((f) => f.question.includes("tazminatı hesaplar mı"))).toBe(true);
  expect(g.related).toContain("kasko-deger-listesi");
});
