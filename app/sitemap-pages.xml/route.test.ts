import { describe, it, expect } from "vitest";
import { GET } from "@/app/sitemap-pages.xml/route";
import { GUIDE_SLUGS } from "@/lib/guides";

describe("sitemap-pages.xml", () => {
  it("includes /rehber and every guide URL", async () => {
    const body = await GET().text();
    expect(body).toContain("/rehber<");
    for (const slug of GUIDE_SLUGS) {
      expect(body).toContain(`/rehber/${slug}<`);
    }
  });
});
