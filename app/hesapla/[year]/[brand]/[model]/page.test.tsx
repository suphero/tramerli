import { render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import * as catalog from "@/lib/catalog";

vi.mock("@/lib/catalog", () => ({
  getVehicle: vi.fn().mockResolvedValue({
    year: 2020, brand: { code: 3, name: "BMW", slug: "bmw" }, model: { code: 520, name: "520I", slug: "520i" },
    current_price: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2019, 2020, 2021] }),
  getCatalogModels: vi.fn().mockResolvedValue([{ code: 520, name: "520I", slug: "520i" }]),
  getPriceHistory: vi.fn().mockResolvedValue([
    { period: "2026-05-01", price: 1700000, valid_from: "2026-05-01", valid_to: "2026-06-01" },
    { period: "2026-06-01", price: 1650000, valid_from: "2026-06-01", valid_to: "2026-07-01" },
  ]),
  getModelYearPrices: vi.fn().mockResolvedValue([]),
  getFxMap: vi.fn().mockResolvedValue({}),
}));
vi.mock("@/components/VehicleCalculator", () => ({ VehicleCalculator: vi.fn(() => <div data-testid="calc" />) }));

import Page, { generateMetadata } from "./page";
import { VehicleCalculator } from "@/components/VehicleCalculator";

it("renders the H1 with the value-oriented title and embeds the calculator", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }), searchParams: Promise.resolve({}) });
  render(ui);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("BMW 520I kaç para eder");
  expect(screen.getByTestId("calc")).toBeInTheDocument();
});

it("shows the freshness stamp and the unique description paragraph (SSR/SEO content)", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }), searchParams: Promise.resolve({}) });
  render(ui);
  expect(screen.getAllByText(/Haziran 2026 dönemi/i).length).toBeGreaterThan(0);
  expect(screen.getByText(/güncel TSB kasko referans değeri/i)).toBeInTheDocument();
});

// Large brands (ford: 205 models, mercedes: 390, motorsiklet: 901, zirai-traktor: 1303)
// would otherwise render hundreds-to-thousands of <Link> components server-side on
// this force-dynamic page and exhaust the Cloudflare Worker CPU budget (Error 1102
// exceededCpu, surfaced as a locked-ReadableStream TypeError). The sibling list must
// stay bounded, with a "see all" link to the brand hub for the rest.
it("caps the sibling-model list and links to the brand hub when a brand has many models", async () => {
  const many = Array.from({ length: 205 }, (_, i) => ({ code: 1000 + i, name: `MODEL ${i}`, slug: `model-${i}` }));
  many[0] = { code: 520, name: "520I", slug: "520i" }; // current vehicle stays in the catalog
  vi.mocked(catalog.getCatalogModels).mockResolvedValueOnce(many);

  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }), searchParams: Promise.resolve({}) });
  render(ui);

  const siblingLinks = screen
    .getAllByRole("link")
    .filter((a) => /^\/hesapla\/2020\/bmw\/model-\d+$/.test(a.getAttribute("href") ?? ""));
  expect(siblingLinks.length).toBeGreaterThan(0);
  expect(siblingLinks.length).toBeLessThanOrEqual(24);

  expect(screen.getByRole("link", { name: /tüm modeller/i })).toHaveAttribute("href", "/hesapla/2020/bmw");
});

// Ahrefs: 1.156 sayfa "tek dofollow iç link" — kardeş listesi hep listenin İLK
// 18'ini gösterince linkler kataloğun başında yoğunlaşıyordu. Pencere mevcut
// modelin etrafından alınırsa her model komşularından da link alır ve iç
// linkler tüm kataloğa dağılır.
it("sibling links form a window around the current model, not the list head", async () => {
  const many = Array.from({ length: 205 }, (_, i) => ({ code: 1000 + i, name: `MODEL ${i}`, slug: `model-${i}` }));
  many[100] = { code: 520, name: "520I", slug: "520i" }; // current vehicle mid-list
  vi.mocked(catalog.getCatalogModels).mockResolvedValueOnce(many);

  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }), searchParams: Promise.resolve({}) });
  render(ui);

  const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
  expect(hrefs).toContain("/hesapla/2020/bmw/model-99");   // immediate neighbours
  expect(hrefs).toContain("/hesapla/2020/bmw/model-101");
  expect(hrefs).not.toContain("/hesapla/2020/bmw/model-1"); // not the list head
});

it("clamps t params dated before the vehicle year before hydrating the calculator", async () => {
  const ui = await Page({
    params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }),
    searchParams: Promise.resolve({ t: ["2015-06-01:50000", "2024-01-01:10000"] }),
  });
  render(ui);
  const props = vi.mocked(VehicleCalculator).mock.calls.at(-1)?.[0];
  expect(props?.initialTramers).toEqual([{ date: "2024-01-01", amount: 10000 }]);
});

// Ahrefs: "Title too long" — the old "… Kaç Para Eder? Güncel Tramerli Değeri | Tramerli"
// tail pushed every leaf title past 60 chars and repeated the brand name. The compact
// form mirrors the site-wide "kaç para eder?" voice (H1 and /hesapla heading).
it("generateMetadata builds the compact Kaç Para Eder? title without the redundant tail", async () => {
  vi.mocked(catalog.getVehicle).mockResolvedValueOnce({
    year: 2020, brand: { code: 3, name: "BMW", slug: "bmw" }, model: { code: 320, name: "320i", slug: "320i" },
    current_price: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2020],
  });
  const md = await generateMetadata({
    params: Promise.resolve({ year: "2020", brand: "bmw", model: "320i" }),
    searchParams: Promise.resolve({}),
  });
  expect(md.title).toBe("2020 BMW 320i Kaç Para Eder? | Tramerli");
  // Ahrefs: "Meta description too long" — the tail is tightened and ends with a CTA.
  expect(md.description).toBe(
    "2020 BMW 320i güncel piyasa değeri ₺1.650.000. TSB kasko bazlı, tramer etkili değeri ücretsiz hesaplayın."
  );
});

// Ahrefs: "Structured data has schema.org validation error" — `priceValidFrom` is not a
// schema.org property (Offer has validFrom/priceValidUntil). Product also needs brand +
// image for rich results.
it("Product JSON-LD is schema.org-valid: validFrom, brand and image — no priceValidFrom", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }), searchParams: Promise.resolve({}) });
  const { container } = render(ui);
  const scripts = Array.from(container.querySelectorAll('script[type="application/ld+json"]'))
    .map((s) => JSON.parse(s.textContent!));
  const product = scripts.find((d) => d["@type"] === "Product");
  expect(product).toBeDefined();
  expect(product.offers.validFrom).toBe("2026-06-01");
  expect(product.offers.priceValidUntil).toBe("2026-07-01");
  expect(product.offers).not.toHaveProperty("priceValidFrom");
  expect(product.brand).toEqual({ "@type": "Brand", name: "BMW" });
  expect(product.image).toBe("https://tramerli.com/opengraph-image.png");
});

it("generateMetadata uses the ready-made site image, which costs no Worker CPU", async () => {
  vi.mocked(catalog.getVehicle).mockResolvedValueOnce({
    year: 2020, brand: { code: 3, name: "BMW", slug: "bmw" }, model: { code: 320, name: "320i", slug: "320i" },
    current_price: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2020],
  });

  const md = await generateMetadata({
    params: Promise.resolve({ year: "2020", brand: "bmw", model: "320i" }),
    searchParams: Promise.resolve({ t: "junk" }),
  });
  const og = (md.openGraph?.images as { url: string }[])[0];
  expect(og.url).toBe("/opengraph-image.png");
  expect(md.openGraph?.url).toBe("/hesapla/2020/bmw/320i");
  expect(md.twitter?.images).toEqual(["/opengraph-image.png"]);
  // Next merges `openGraph` wholesale rather than deep-merging with the parent
  // layout's — the leaf must carry these itself or the share card silently
  // loses siteName/locale/type when a crawler reads it.
  expect(md.openGraph?.siteName).toBe("Tramerli");
  expect(md.openGraph?.locale).toBe("tr_TR");
});

it("generateMetadata sets the priced image for a link sent with the share button", async () => {
  vi.mocked(catalog.getVehicle).mockResolvedValueOnce({
    year: 2020, brand: { code: 3, name: "BMW", slug: "bmw" }, model: { code: 320, name: "320i", slug: "320i" },
    current_price: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2020],
  });

  const md = await generateMetadata({
    params: Promise.resolve({ year: "2020", brand: "bmw", model: "320i" }),
    searchParams: Promise.resolve({ paylas: "1" }),
  });
  const og = (md.openGraph?.images as { url: string }[])[0];
  expect(og.url).toBe("/api/og?year=2020&brand=bmw&model=320i");
  // Facebook reads the metadata from og:url: without the key it would show the site image.
  expect(md.openGraph?.url).toBe("/hesapla/2020/bmw/320i?paylas=1");
  expect(md.alternates?.canonical).toBe("/hesapla/2020/bmw/320i");
});

it("generateMetadata carries valid t params into the og image URL", async () => {
  vi.mocked(catalog.getVehicle).mockResolvedValueOnce({
    year: 2020, brand: { code: 3, name: "BMW", slug: "bmw" }, model: { code: 320, name: "320i", slug: "320i" },
    current_price: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2020],
  });

  const md = await generateMetadata({
    params: Promise.resolve({ year: "2020", brand: "bmw", model: "320i" }),
    searchParams: Promise.resolve({ t: ["2024-01-15:50000", "junk"] }),
  });
  const og = (md.openGraph?.images as { url: string }[])[0];
  expect(og.url).toBe("/api/og?year=2020&brand=bmw&model=320i&t=2024-01-15%3A50000");
  expect(md.openGraph?.url).toBe("/hesapla/2020/bmw/320i?t=2024-01-15%3A50000");
  expect(md.alternates?.canonical).toBe("/hesapla/2020/bmw/320i");
});
