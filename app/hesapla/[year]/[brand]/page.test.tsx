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

import Page, { generateMetadata } from "./page";

// Ahrefs: "Open Graph URL not matching canonical" — og set edilmeyince layout'un
// og:url'ü (ana sayfa) miras kalıyordu. Helper og'yi canonical'dan üretir.
it("generateMetadata: og:url matches canonical and og image is present", async () => {
  const md = await generateMetadata({
    params: Promise.resolve({ year: "2020", brand: "bmw" }),
    searchParams: Promise.resolve({}),
  });
  expect(md.alternates?.canonical).toBe("/hesapla/2020/bmw");
  expect(md.openGraph?.url).toBe("/hesapla/2020/bmw");
  expect((md.openGraph?.images as { url: string }[])[0].url).toBeTruthy();
});

// ── Pagination (Ahrefs "orphan page" düzeltmesi) ─────────────────────────────
// Eski tasarım ilk 50 modeli basıp gerisini client-side "Tümünü göster" butonuna
// saklıyordu; crawler o linkleri hiç göremediği için 50. sıradan sonraki her model
// iç link alamıyordu (3.469 orphan). Yeni tasarım: 200 model/sayfa, düz <a>
// linkleriyle server'da render; ?sayfa=N sayfaları da düz <a> ile birbirine bağlı.

const manyModels = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    code: 1000 + i,
    name: `MODEL ${i + 1}`,
    slug: `model-${i + 1}`,
    price: 100000 + i,
  }));

function modelLinks() {
  return screen
    .getAllByRole("link")
    .filter((a) => /^\/hesapla\/2020\/bmw\/model-\d+$/.test(a.getAttribute("href") ?? ""));
}

it("page 1 renders the first 200 models as crawlable links plus links to the other pages", async () => {
  vi.mocked(getBrandSummary).mockResolvedValueOnce({
    models: manyModels(450), valid_from: "2026-06-01", valid_to: "2026-07-01", years: [2020],
  });
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) });
  render(ui);
  const links = modelLinks();
  expect(links.length).toBe(200);
  expect(links[0]).toHaveAttribute("href", "/hesapla/2020/bmw/model-1");
  expect(links[199]).toHaveAttribute("href", "/hesapla/2020/bmw/model-200");
  expect(screen.getByRole("link", { name: "2" })).toHaveAttribute("href", "/hesapla/2020/bmw?sayfa=2");
  expect(screen.getByRole("link", { name: "3" })).toHaveAttribute("href", "/hesapla/2020/bmw?sayfa=3");
});

it("?sayfa=2 renders models 201–400 and links back to the CLEAN page-1 URL (no ?sayfa=1 duplicate)", async () => {
  vi.mocked(getBrandSummary).mockResolvedValueOnce({
    models: manyModels(450), valid_from: "2026-06-01", valid_to: "2026-07-01", years: [2020],
  });
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({ sayfa: "2" }) });
  const { container } = render(ui);
  const links = modelLinks();
  expect(links.length).toBe(200);
  expect(links[0]).toHaveAttribute("href", "/hesapla/2020/bmw/model-201");
  expect(screen.getByRole("link", { name: "1" })).toHaveAttribute("href", "/hesapla/2020/bmw");

  // ItemList JSON-LD görünen dilimle hizalı: mutlak pozisyonlar, toplam adet.
  const data = Array.from(container.querySelectorAll('script[type="application/ld+json"]'))
    .map((s) => JSON.parse(s.textContent!))
    .find((d) => d["@type"] === "ItemList");
  expect(data.numberOfItems).toBe(450);
  expect(data.itemListElement.length).toBe(200);
  expect(data.itemListElement[0].position).toBe(201);
  expect(data.itemListElement[0].url).toContain("/hesapla/2020/bmw/model-201");
});

it("redirects to the base hub when ?sayfa is out of range", async () => {
  vi.mocked(getBrandSummary).mockResolvedValueOnce({
    models: manyModels(450), valid_from: "2026-06-01", valid_to: "2026-07-01", years: [2020],
  });
  await expect(
    Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({ sayfa: "99" }) })
  ).rejects.toThrow("NEXT_REDIRECT:/hesapla/2020/bmw");
});

it("generateMetadata: page 2 is self-canonical with ?sayfa=2 and a distinct title", async () => {
  const md = await generateMetadata({
    params: Promise.resolve({ year: "2020", brand: "bmw" }),
    searchParams: Promise.resolve({ sayfa: "2" }),
  });
  expect(md.alternates?.canonical).toBe("/hesapla/2020/bmw?sayfa=2");
  expect(md.openGraph?.url).toBe("/hesapla/2020/bmw?sayfa=2");
  expect(String(md.title)).toContain("Sayfa 2");
});

it("brand hub links each model to its leaf page", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) });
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
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) });
  render(ui);
  expect(screen.getByText(/TSB kasko değer aralığı/i)).toBeDefined();
});

it("brand hub stat box mentions cheapest and priciest model names", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) });
  render(ui);
  // "en uygun:" (with colon) is specific to the stat box paragraph
  const statPara = screen.getByText(/en uygun:/i);
  expect(statPara.textContent).toContain("520I");  // cheapest
  expect(statPara.textContent).toContain("530I");  // priciest
});

it("brand hub renders intro paragraph mentioning tramer kaydı", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) });
  render(ui);
  expect(screen.getByText(/tramer kaydınızı girerek/i)).toBeDefined();
});

it("brand hub renders /bul cross-links", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) });
  render(ui);
  expect(
    screen.getByRole("link", { name: /değerini en iyi koruyan/i })
  ).toHaveAttribute("href", "/bul/reel-degerini-koruyan-araclar");
  expect(
    screen.getByRole("link", { name: /en yüksek değerli/i })
  ).toHaveAttribute("href", "/bul/en-yuksek-degerli-araclar");
});

it("brand hub embeds ItemList JSON-LD with model leaf URLs", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) });
  const { container } = render(ui);
  const script = container.querySelector('script[type="application/ld+json"]');
  expect(script).not.toBeNull();
  const data = JSON.parse(script!.textContent!);
  expect(data["@type"]).toBe("ItemList");
  expect(data.itemListElement[0].url).toContain("/hesapla/2020/bmw/520i");
  expect(data.itemListElement[1].url).toContain("/hesapla/2020/bmw/530i");
});

it("brand hub renders the median depreciation chart", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) });
  render(ui);
  expect(screen.getByRole("region", { name: /markanın yıllara göre medyan değeri/i })).toBeInTheDocument();
  expect(screen.getByText(/gösterge niteliğindedir/i)).toBeInTheDocument();
});

// Redirect guard tests — brand exists in catalog but summary is null
it("redirects to /hesapla/{year} when getBrandSummary returns null", async () => {
  vi.mocked(getBrandSummary).mockResolvedValueOnce(null);
  await expect(
    Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) })
  ).rejects.toThrow("NEXT_REDIRECT:/hesapla/2020");
});

// Redirect guard tests — brand slug not present in catalog at all
it("redirects to /hesapla/{year} when brand is unknown", async () => {
  await expect(
    Page({ params: Promise.resolve({ year: "2020", brand: "yok" }), searchParams: Promise.resolve({}) })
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
    Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }), searchParams: Promise.resolve({}) })
  ).rejects.toThrow("NEXT_REDIRECT:/hesapla/2020");
});
