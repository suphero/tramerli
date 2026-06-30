import { describe, it, expect } from "vitest";
import { generateMetadata } from "@/app/bul/[slug]/page";

describe("bul preset page metadata", () => {
  it("sets title + canonical for a known slug", async () => {
    const md = await generateMetadata({
      params: Promise.resolve({ slug: "reel-degerini-koruyan-araclar" }),
    });
    expect(md.title).toMatch(/Reel/i);
    expect(md.alternates?.canonical).toBe("/bul/reel-degerini-koruyan-araclar");
  });
  it("returns empty metadata for an unknown slug", async () => {
    const md = await generateMetadata({ params: Promise.resolve({ slug: "yok" }) });
    expect(md.title).toBeUndefined();
  });
});
