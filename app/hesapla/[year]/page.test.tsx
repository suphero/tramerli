import { render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn().mockResolvedValue([{ code: 3, name: "BMW", slug: "bmw" }]),
  getYearSummary: vi.fn().mockResolvedValue({
    min_price: 500000,
    max_price: 1500000,
    brand_count: 5,
    model_count: 42,
    valid_from: "2026-06-01",
    valid_to: "2026-07-01",
  }),
}));

import Page, { generateMetadata } from "./page";

it("generateMetadata: og:url matches canonical and og image is present", async () => {
  const md = await generateMetadata({ params: Promise.resolve({ year: "2020" }) });
  expect(md.alternates?.canonical).toBe("/hesapla/2020");
  expect(md.openGraph?.url).toBe("/hesapla/2020");
  expect((md.openGraph?.images as { url: string }[])[0].url).toBeTruthy();
});

it("year hub lists brands linking to brand hubs", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020" }) });
  render(ui);
  expect(screen.getByRole("link", { name: "BMW" })).toHaveAttribute("href", "/hesapla/2020/bmw");
});

it("year hub renders stat box with price range when summary is present", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020" }) });
  render(ui);
  expect(screen.getByText(/TSB kasko değer aralığı/i)).toBeDefined();
  expect(screen.getByText(/5 marka/)).toBeDefined();
  expect(screen.getByText(/42 model/)).toBeDefined();
});

it("year hub renders intro paragraph", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020" }) });
  render(ui);
  expect(screen.getByText(/tramer etkili güncel değerlerini saniyeler içinde/i)).toBeDefined();
});

it("year hub renders /bul cross-links", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020" }) });
  render(ui);
  expect(screen.getByRole("link", { name: /değerini en iyi koruyan/i })).toHaveAttribute(
    "href",
    "/bul/reel-degerini-koruyan-araclar"
  );
  expect(screen.getByRole("link", { name: /en yüksek değerli/i })).toHaveAttribute(
    "href",
    "/bul/en-yuksek-degerli-araclar"
  );
  expect(screen.getByRole("link", { name: /en düşük değerli/i })).toHaveAttribute(
    "href",
    "/bul/en-dusuk-degerli-araclar"
  );
});

it("year hub hides stat box when summary is null", async () => {
  const { getYearSummary } = await import("@/lib/catalog");
  (getYearSummary as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
  const ui = await Page({ params: Promise.resolve({ year: "2021" }) });
  render(ui);
  expect(screen.queryByText(/TSB kasko değer aralığı/i)).toBeNull();
});
