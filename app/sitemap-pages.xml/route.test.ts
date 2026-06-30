import { describe, it, expect } from "vitest";
import { GET } from "@/app/sitemap-pages.xml/route";
import { GUIDE_SLUGS } from "@/lib/guides";
import { PRESET_SLUGS } from "@/lib/presets";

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
