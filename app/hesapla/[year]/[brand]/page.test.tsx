import { render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { getBrandSummary } from "@/lib/catalog";

vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn().mockResolvedValue([{ code: 3, name: "BMW", slug: "bmw" }]),
  getBrandSummary: vi.fn().mockResolvedValue({
    models: [
      { code: 520, name: "520I", slug: "520i", price: 1650000 },
      { code: 530, name: "530I", slug: "530i", price: 2100000 },
    ],
    valid_from: "2026-06-01",
    valid_to: "2026-07-01",
  }),
  getBrandYearMedians: vi.fn().mockResolvedValue([
    { year: 2024, price: 500000 },
    { year: 2025, price: 650000 },
    { year: 2026, price: 800000 },
  ]),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => { throw new Error("NEXT_REDIRECT:" + url); }),
}));

import Page from "./page";

it("brand hub links each model to its leaf page", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) });
  render(ui);
  expect(screen.getByRole("link", { name: /520I/ })).toHaveAttribute(
    "href",
    "/hesapla/2020/bmw/520i"
  );
  expect(screen.getByRole("link", { name: /530I/ })).toHaveAttribute(
    "href",
    "/hesapla/2020/bmw/530i"
  );
});

it("brand hub renders stat box with TSB price range text", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) });
  render(ui);
  expect(screen.getByText(/TSB kasko değer aralığı/i)).toBeDefined();
});

it("brand hub stat box mentions cheapest and priciest model names", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) });
  render(ui);
  // "en uygun:" (with colon) is specific to the stat box paragraph
  const statPara = screen.getByText(/en uygun:/i);
  expect(statPara.textContent).toContain("520I");  // cheapest
  expect(statPara.textContent).toContain("530I");  // priciest
});

it("brand hub renders intro paragraph mentioning tramer kaydı", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) });
  render(ui);
  expect(screen.getByText(/tramer kaydınızı girerek/i)).toBeDefined();
});

it("brand hub renders /bul cross-links", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) });
  render(ui);
  expect(
    screen.getByRole("link", { name: /değerini en iyi koruyan/i })
  ).toHaveAttribute("href", "/bul/reel-degerini-koruyan-araclar");
  expect(
    screen.getByRole("link", { name: /en yüksek değerli/i })
  ).toHaveAttribute("href", "/bul/en-yuksek-degerli-araclar");
});

it("brand hub embeds ItemList JSON-LD with model leaf URLs", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) });
  const { container } = render(ui);
  const script = container.querySelector('script[type="application/ld+json"]');
  expect(script).not.toBeNull();
  const data = JSON.parse(script!.textContent!);
  expect(data["@type"]).toBe("ItemList");
  expect(data.itemListElement[0].url).toContain("/hesapla/2020/bmw/520i");
  expect(data.itemListElement[1].url).toContain("/hesapla/2020/bmw/530i");
});

it("brand hub renders the median depreciation chart", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) });
  render(ui);
  expect(screen.getByRole("region", { name: /markanın yıllara göre medyan değeri/i })).toBeInTheDocument();
  expect(screen.getByText(/gösterge niteliğindedir/i)).toBeInTheDocument();
});

// Redirect guard tests — brand exists in catalog but summary is null
it("redirects to /hesapla/{year} when getBrandSummary returns null", async () => {
  vi.mocked(getBrandSummary).mockResolvedValueOnce(null);
  await expect(
    Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) })
  ).rejects.toThrow("NEXT_REDIRECT:/hesapla/2020");
});

// Redirect guard tests — brand slug not present in catalog at all
it("redirects to /hesapla/{year} when brand is unknown", async () => {
  await expect(
    Page({ params: Promise.resolve({ year: "2020", brand: "yok" }) })
  ).rejects.toThrow("NEXT_REDIRECT:/hesapla/2020");
});

// Redirect guard tests — brand exists and summary is returned but models list is empty
it("redirects to /hesapla/{year} when summary.models is empty", async () => {
  vi.mocked(getBrandSummary).mockResolvedValueOnce({
    models: [],
    valid_from: "2026-06-01",
    valid_to: "2026-07-01",
    years: [],
  });
  await expect(
    Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) })
  ).rejects.toThrow("NEXT_REDIRECT:/hesapla/2020");
});
