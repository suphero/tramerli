import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getStatsSeries: vi.fn().mockResolvedValue([
    { period: 202505, value: 210295 },
    { period: 202604, value: 182034 },
    { period: 202605, value: 159623 },
  ]),
  getStatsBreakdown: vi.fn().mockResolvedValue({
    period: 202605,
    rows: [
      { vehicleType: "toplam", value: 159623 },
      { vehicleType: "otomobil", value: 90000 },
    ],
  }),
  // ProvinceSection (yalnız ikinci-el-devir'de render olur) — varsayılan boş
  // snapshot: diğer sayfalarda hiç çağrılmaz, bu sayfada da "veri yok" dalına düşer.
  getProvinceSnapshot: vi.fn().mockResolvedValue([]),
}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }),
}));

import Page, { generateMetadata } from "./page";
import { getStatsSeries, getStatsBreakdown, getProvinceSnapshot } from "@/lib/catalog";

function ldScripts(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.innerHTML);
}

describe("istatistik sayfası", () => {
  it("renders h1, latest value, changes, source stamp and cross-link", async () => {
    const ui = await Page({ params: Promise.resolve({ slug: "yeni-kayit" }) });
    render(ui);
    expect(screen.getByRole("heading", { level: 1, name: /trafiğe yeni kayıt/i })).toBeInTheDocument();
    expect(screen.getByText("159.623")).toBeInTheDocument();
    expect(screen.getAllByText(/önceki aya göre/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Kaynak: TÜİK, Motorlu Kara Taşıtları · Mayıs 2026/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /aracınız kaç para eder/i })).toHaveAttribute("href", "/hesapla");
  });

  it("Dataset JSON-LD: isAccessibleForFree true, no license claim", async () => {
    const ui = await Page({ params: Promise.resolve({ slug: "yeni-kayit" }) });
    const { container } = render(ui);
    const datasetJson = ldScripts(container).find((s) => s.includes('"@type":"Dataset"'));
    expect(datasetJson).toBeDefined();
    const dataset = JSON.parse(datasetJson as string) as Record<string, unknown>;
    expect(dataset.isAccessibleForFree).toBe(true);
    expect(dataset.license).toBeUndefined();
  });

  it("unknown slug → notFound", async () => {
    await expect(Page({ params: Promise.resolve({ slug: "yok" }) })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("empty series → 'Veri hazırlanıyor' state (no crash)", async () => {
    vi.mocked(getStatsSeries).mockResolvedValueOnce([]);
    const ui = await Page({ params: Promise.resolve({ slug: "ikinci-el-devir" }) });
    render(ui);
    expect(screen.getByText(/veri hazırlanıyor/i)).toBeInTheDocument();
  });

  it("D1 hatası → 'Veri hazırlanıyor' durumu (sayfa 500 vermez)", async () => {
    vi.mocked(getStatsSeries).mockRejectedValueOnce(new Error("d1 down"));
    vi.mocked(getStatsBreakdown).mockRejectedValueOnce(new Error("d1 down"));
    const ui = await Page({ params: Promise.resolve({ slug: "yeni-kayit" }) });
    render(ui);
    expect(screen.getByText(/veri hazırlanıyor/i)).toBeInTheDocument();
  });

  it("generateMetadata: canonical + og alanları + Dataset başlığı", async () => {
    const md = await generateMetadata({ params: Promise.resolve({ slug: "ikinci-el-devir" }) });
    expect(md.alternates?.canonical).toBe("/istatistikler/ikinci-el-devir");
    expect(md.openGraph?.siteName).toBe("Tramerli");
    expect(md.openGraph?.locale).toBe("tr_TR");
    expect(md.title).toMatch(/İkinci El Araç Devir/);
  });

  it("ikinci-el-devir hub: snapshot doluysa 'İllere göre devir' bölümü render olur (81 il, İstanbul linki)", async () => {
    vi.mocked(getProvinceSnapshot).mockResolvedValueOnce([
      { code: "TR100", period: 202605, value: 15000 },
      { code: "TR100", period: 202604, value: 14000 },
    ]);
    const ui = await Page({ params: Promise.resolve({ slug: "ikinci-el-devir" }) });
    render(ui);
    expect(screen.getByRole("heading", { level: 2, name: "İllere göre devir" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "İstanbul" })).toHaveAttribute(
      "href",
      "/istatistikler/ikinci-el-devir/istanbul"
    );
  });

  it("diğer istatistik sayfaları il bölümünü hiç render etmez", async () => {
    const ui = await Page({ params: Promise.resolve({ slug: "yeni-kayit" }) });
    render(ui);
    expect(screen.queryByRole("heading", { level: 2, name: "İllere göre devir" })).not.toBeInTheDocument();
  });
});
