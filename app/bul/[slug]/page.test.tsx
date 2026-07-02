import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

// vi.mock calls hoist above imports — must sit before the `@/app/bul/[slug]/page`
// import so `generateMetadata`/`Page` pick up the mocked `searchVehicles`.
vi.mock("@/lib/catalog", () => ({
  searchVehicles: vi.fn().mockResolvedValue([
    {
      year: 2020,
      brand: { code: 3, name: "ALFA ROMEO", slug: "alfa-romeo" },
      model: { code: 1026, name: "GIULIA", slug: "giulia" },
      current_price: 2_500_000, nominal_change: 0.4, real_change: 0.05,
      start_price: 2_000_000, end_period: 202606, start_period: 202506,
    },
  ]),
}));

import Page, { generateMetadata } from "@/app/bul/[slug]/page";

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
  it("sets the dynamic preset og image with inherited og fields", async () => {
    const md = await generateMetadata({
      params: Promise.resolve({ slug: "reel-degerini-koruyan-araclar" }),
    });
    const og = (md.openGraph?.images as { url: string }[])[0];
    expect(og.url).toBe("/api/og?preset=reel-degerini-koruyan-araclar");
    expect(md.openGraph?.siteName).toBe("Tramerli");
    expect(md.openGraph?.locale).toBe("tr_TR");
    expect((md.twitter as { card?: string })?.card).toBe("summary_large_image");
  });
});

describe("bul preset page render", () => {
  it("renders the share actions below the list", async () => {
    const ui = await Page({ params: Promise.resolve({ slug: "reel-degerini-koruyan-araclar" }) });
    render(ui);
    expect(screen.getByRole("button", { name: /linki kopyala/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /görseli indir/i })).toBeInTheDocument();
  });
});
