// @vitest-environment node
import { describe, it, expect } from "vitest";
import { GET } from "@/app/sitemap-pages.xml/route";
import { GUIDE_SLUGS } from "@/lib/guides";
import { PRESET_SLUGS } from "@/lib/presets";
import { STAT_SLUGS } from "@/lib/stats-pages";
import { PROVINCES } from "@/lib/provinces";

describe("sitemap-pages.xml", () => {
  it("includes /rehber and every guide URL", async () => {
    const body = await GET().text();
    expect(body).toContain("/rehber<");
    for (const slug of GUIDE_SLUGS) {
      expect(body).toContain(`/rehber/${slug}<`);
    }
  });
});

describe("sitemap includes finder pages", () => {
  it("lists /bul and every preset", async () => {
    const res = GET();
    const body = await res.text();
    expect(body).toContain("https://tramerli.com/bul</loc>");
    for (const slug of PRESET_SLUGS) {
      expect(body).toContain(`https://tramerli.com/bul/${slug}`);
    }
  });
});

describe("sitemap includes stats pages", () => {
  it("lists the illere-gore-devir hub page", async () => {
    const body = await GET().text();
    expect(body).toContain("https://tramerli.com/istatistikler/illere-gore-devir<");
  });

  it("lists the markaya-gore-kayit page with priority 0.7", async () => {
    const body = await GET().text();
    expect(body).toContain("https://tramerli.com/istatistikler/markaya-gore-kayit<");
    const line = body.split("\n").find((l) => l.includes("/istatistikler/markaya-gore-kayit<"));
    expect(line).toContain("<priority>0.7</priority>");
  });

  it("lists every /istatistikler stat page", async () => {
    const res = GET();
    const body = await res.text();
    for (const slug of STAT_SLUGS) {
      expect(body).toContain(`https://tramerli.com/istatistikler/${slug}`);
    }
  });
});

describe("sitemap includes province pages", () => {
  it("lists all 81 province devir pages with priority 0.6, e.g. İstanbul", async () => {
    const body = await GET().text();
    expect(PROVINCES.length).toBe(81);

    for (const p of PROVINCES) {
      expect(body).toContain(`https://tramerli.com/istatistikler/ikinci-el-devir/${p.slug}<`);
    }

    // Exactly 81 province URLs — the hub URL itself (…/ikinci-el-devir</loc>,
    // no trailing province segment) must NOT match this pattern.
    const provinceUrlCount = (
      body.match(/https:\/\/tramerli\.com\/istatistikler\/ikinci-el-devir\/[a-z0-9-]+</g) ?? []
    ).length;
    expect(provinceUrlCount).toBe(81);

    const istanbulLine = body.split("\n").find((l) => l.includes("/istatistikler/ikinci-el-devir/istanbul<"));
    expect(istanbulLine).toContain("<priority>0.6</priority>");
  });
});
