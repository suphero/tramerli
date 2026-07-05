import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

// vi.mock calls hoist above imports — must sit before the `@/app/bul/[slug]/page`
// import so `generateMetadata`/`Page` pick up the mocked `searchVehicles`/`getAgeRows`.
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
  getAgeRows: vi.fn(),
}));

import Page, { generateMetadata } from "@/app/bul/[slug]/page";
import { getAgeRows } from "@/lib/catalog";

const noSearchParams = Promise.resolve({});

describe("bul preset page metadata", () => {
  it("sets title + canonical for a known slug", async () => {
    const md = await generateMetadata({
      params: Promise.resolve({ slug: "reel-degerini-koruyan-araclar" }),
    });
    expect(md.title).toMatch(/Reel/i);
    expect(md.alternates?.canonical).toBe("/bul/reel-degerini-koruyan-araclar");
    // Ahrefs invariant'ı: og:url her sayfada canonical ile aynı olmalı.
    expect(md.openGraph?.url).toBe("/bul/reel-degerini-koruyan-araclar");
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
  it("also covers a 'yas' axis slug (no 404 guard) — same generateMetadata flow", async () => {
    const md = await generateMetadata({
      params: Promise.resolve({ slug: "yasa-gore-deger-kaybi-en-dusuk-araclar" }),
    });
    expect(md.title).toMatch(/Yaşa Göre/i);
    expect(md.alternates?.canonical).toBe("/bul/yasa-gore-deger-kaybi-en-dusuk-araclar");
  });
});

describe("bul preset page render", () => {
  it("renders the share actions below the list", async () => {
    const ui = await Page({
      params: Promise.resolve({ slug: "reel-degerini-koruyan-araclar" }),
      searchParams: noSearchParams,
    });
    render(ui);
    expect(screen.getByRole("button", { name: /linki kopyala/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /görseli indir/i })).toBeInTheDocument();
  });
});

const AGE_MODEL_ROW = {
  to_year: 2024, from_year: 2023,
  brand: { code: 3, name: "ALFA ROMEO", slug: "alfa-romeo" },
  model: { code: 1026, name: "GIULIA", slug: "giulia" },
  price: 1_000_000, drop_amount: -100_000, drop_ratio: -0.1,
};

const AGE_BRAND_ROW = {
  brand: { code: 3, name: "ALFA ROMEO", slug: "alfa-romeo" },
  model_count: 5, max_to_year: 2024,
  drop_amount: -100_000, drop_ratio: -0.1,
};

function ld(container: HTMLElement): string {
  return Array.from(container.querySelectorAll('script[type="application/ld+json"]'))
    .map((s) => s.innerHTML)
    .join("");
}

describe("bul preset page yas render", () => {
  it("renders the switch controls, the note line, and leaf-URL ItemList JSON-LD for a model-level preset", async () => {
    vi.mocked(getAgeRows).mockReset().mockResolvedValueOnce([AGE_MODEL_ROW]);
    const ui = await Page({
      params: Promise.resolve({ slug: "yasa-gore-deger-kaybi-en-dusuk-araclar" }),
      searchParams: noSearchParams,
    });
    const { container } = render(ui);

    expect(screen.getByRole("button", { name: "Oran" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1 yıl" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/1 yıl farkı · güncel dönem kesiti/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /linki kopyala/i })).toBeInTheDocument();

    expect(ld(container)).toContain("https://tramerli.com/hesapla/2024/alfa-romeo/giulia");
    expect(getAgeRows).toHaveBeenCalledWith("model", "age_drop_min", 1, "oran", 25, 0);
  });

  it("uses brand-hub URLs in ItemList JSON-LD for a marka-level preset", async () => {
    vi.mocked(getAgeRows).mockReset().mockResolvedValueOnce([AGE_BRAND_ROW]);
    const ui = await Page({
      params: Promise.resolve({ slug: "yasa-gore-deger-kaybi-en-dusuk-markalar" }),
      searchParams: noSearchParams,
    });
    const { container } = render(ui);

    expect(ld(container)).toContain("https://tramerli.com/hesapla/2024/alfa-romeo");
    expect(ld(container)).not.toContain("giulia");
    expect(getAgeRows).toHaveBeenCalledWith("marka", "age_drop_min", 1, "oran", 25, 0);
  });

  it("clamps an out-of-range ?n=9 to 1 before calling getAgeRows", async () => {
    vi.mocked(getAgeRows).mockReset().mockResolvedValueOnce([AGE_MODEL_ROW]);
    await Page({
      params: Promise.resolve({ slug: "yasa-gore-deger-kaybi-en-dusuk-araclar" }),
      searchParams: Promise.resolve({ n: "9" }),
    });
    expect(getAgeRows).toHaveBeenCalledWith("model", "age_drop_min", 1, "oran", 25, 0);
  });

  it("passes an unknown ?m through as 'oran' and a valid ?m=tutar through unchanged", async () => {
    vi.mocked(getAgeRows).mockReset().mockResolvedValue([AGE_MODEL_ROW]);
    await Page({
      params: Promise.resolve({ slug: "yasa-gore-deger-kaybi-en-dusuk-araclar" }),
      searchParams: Promise.resolve({ m: "junk" }),
    });
    expect(getAgeRows).toHaveBeenCalledWith("model", "age_drop_min", 1, "oran", 25, 0);

    vi.mocked(getAgeRows).mockClear();
    await Page({
      params: Promise.resolve({ slug: "yasa-gore-deger-kaybi-en-dusuk-araclar" }),
      searchParams: Promise.resolve({ m: "tutar", n: "3" }),
    });
    expect(getAgeRows).toHaveBeenCalledWith("model", "age_drop_min", 3, "tutar", 25, 0);
  });
});

it("yas sayfası reel listesine crossRef linki verir", async () => {
  const ui = await Page({
    params: Promise.resolve({ slug: "yasa-gore-deger-kaybi-en-dusuk-araclar" }),
    searchParams: Promise.resolve({}),
  });
  render(ui);
  expect(screen.getByRole("link", { name: "Reel değerini koruyan araçlar" })).toHaveAttribute(
    "href",
    "/bul/reel-degerini-koruyan-araclar"
  );
});

it("reel sayfası yas listesine crossRef linki verir", async () => {
  const ui = await Page({
    params: Promise.resolve({ slug: "reel-degerini-koruyan-araclar" }),
    searchParams: Promise.resolve({}),
  });
  render(ui);
  expect(
    screen.getByRole("link", { name: "Yaşa göre değer kaybı en düşük araçlar" })
  ).toHaveAttribute("href", "/bul/yasa-gore-deger-kaybi-en-dusuk-araclar");
});

it("USD koruyan sayfası switch + USD disclaimer render eder", async () => {
  const ui = await Page({
    params: Promise.resolve({ slug: "dolar-bazinda-deger-koruyan-araclar" }),
    searchParams: Promise.resolve({}),
  });
  render(ui);
  expect(screen.getByRole("group", { name: "Değer merceği" })).toBeInTheDocument();
  // Basis-aware kaynak damgası reference TCMB USD/TRY.
  expect(screen.getAllByText(/TCMB USD\/TRY/).length).toBeGreaterThanOrEqual(2);
  // Assert on text unique to USD disclaimer (not in enflasyon branch).
  expect(screen.getByText(/dolara çevrilmiş hâli/)).toBeInTheDocument();
});
