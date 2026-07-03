import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getProvinceSeries: vi.fn().mockResolvedValue([
    { period: 202505, value: 13000 },
    { period: 202604, value: 14000 },
    { period: 202605, value: 15000 },
  ]),
  getStatsSeries: vi.fn().mockResolvedValue([
    { period: 202604, value: 140000 },
    { period: 202605, value: 150000 },
  ]),
  // Hub page ile aynı @/lib/catalog mock'u paylaşılır (route çakışması testi) —
  // hub'ın kendi bağımlılıkları da burada karşılanmalı.
  getStatsBreakdown: vi.fn().mockResolvedValue(null),
  getProvinceSnapshot: vi.fn().mockResolvedValue([]),
}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }),
}));

import Page, { generateMetadata } from "./page";
import HubPage from "@/app/istatistikler/[slug]/page";
import { getProvinceSeries, getStatsSeries } from "@/lib/catalog";

function ldScripts(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.innerHTML);
}

describe("il sayfası — /istatistikler/ikinci-el-devir/[il]", () => {
  it("renders h1, latest value, MoM, Türkiye payı, breadcrumb and cross-links for istanbul", async () => {
    const ui = await Page({ params: Promise.resolve({ il: "istanbul" }) });
    render(ui);

    expect(
      screen.getByRole("heading", { level: 1, name: "İstanbul ikinci el araç devir istatistikleri" })
    ).toBeInTheDocument();
    expect(screen.getByText("15.000")).toBeInTheDocument();
    expect(screen.getAllByText(/önceki aya göre/i).length).toBeGreaterThan(0);

    // 15000 / 150000 = %10 Türkiye payı.
    expect(screen.getByText(/Türkiye toplamındaki payı/)).toBeInTheDocument();
    expect(screen.getByText("%10")).toBeInTheDocument();

    // Breadcrumb son öge — link değil, aria-current="page".
    expect(screen.getByText("İstanbul")).toHaveAttribute("aria-current", "page");

    expect(screen.getByRole("link", { name: /tüm illere göre devir/i })).toHaveAttribute(
      "href",
      "/istatistikler/illere-gore-devir"
    );
    expect(screen.getByRole("link", { name: /araç piyasası ve listeler/i })).toHaveAttribute("href", "/bul");
  });

  it("unknown il slug → notFound", async () => {
    await expect(Page({ params: Promise.resolve({ il: "yok-boyle-bir-yer" }) })).rejects.toThrow(
      "NEXT_NOT_FOUND"
    );
  });

  it("Türkiye payı yalnız AYNI dönemin TR değeriyle hesaplanır — dönemler ayrışıksa satır hiç görünmez", async () => {
    // İki tablo ayrı yazılır (Plan A izolasyonu): il serisi 202605'e gelmişken
    // TR toplam serisi 202604'te kalmış olabilir. Son noktaları bölmek yanlış
    // yüzde üretir — eşleşen dönem yoksa pay satırı gösterilmez.
    vi.mocked(getStatsSeries).mockResolvedValueOnce([
      { period: 202603, value: 130000 },
      { period: 202604, value: 140000 },
    ]);
    const ui = await Page({ params: Promise.resolve({ il: "istanbul" }) });
    render(ui);
    expect(screen.getByText("15.000")).toBeInTheDocument(); // il verisi normal render olur
    expect(screen.queryByText(/Türkiye toplamındaki payı/)).not.toBeInTheDocument();
  });

  it("empty series → 'Veri hazırlanıyor' state (no crash, no Türkiye payı line)", async () => {
    vi.mocked(getProvinceSeries).mockResolvedValueOnce([]);
    const ui = await Page({ params: Promise.resolve({ il: "istanbul" }) });
    render(ui);
    expect(screen.getByText(/veri hazırlanıyor/i)).toBeInTheDocument();
    expect(screen.queryByText(/Türkiye toplamındaki payı/)).not.toBeInTheDocument();
  });

  it("Dataset JSON-LD: spatialCoverage + isAccessibleForFree, no license claim", async () => {
    const ui = await Page({ params: Promise.resolve({ il: "istanbul" }) });
    const { container } = render(ui);
    const datasetJson = ldScripts(container).find((s) => s.includes('"@type":"Dataset"'));
    expect(datasetJson).toBeDefined();
    const dataset = JSON.parse(datasetJson as string) as Record<string, unknown>;
    expect(dataset.isAccessibleForFree).toBe(true);
    expect(dataset.spatialCoverage).toEqual({ "@type": "Place", name: "İstanbul" });
    expect(dataset.license).toBeUndefined();
  });

  it("generateMetadata: canonical + title + og alanları for istanbul", async () => {
    const md = await generateMetadata({ params: Promise.resolve({ il: "istanbul" }) });
    expect(md.alternates?.canonical).toBe("/istatistikler/ikinci-el-devir/istanbul");
    expect(md.title).toMatch(/İstanbul İkinci El Araç Devir İstatistikleri/);
    expect(md.openGraph?.locale).toBe("tr_TR");
  });

  it("generateMetadata: bilinmeyen slug → boş metadata (throw yok)", async () => {
    const md = await generateMetadata({ params: Promise.resolve({ il: "yok" }) });
    expect(md).toEqual({});
  });

  it("route çakışması yok: hub (/istatistikler/ikinci-el-devir) ve il (/istatistikler/ikinci-el-devir/istanbul) bir arada çalışır", async () => {
    const hubUi = await HubPage({ params: Promise.resolve({ slug: "ikinci-el-devir" }) });
    const hub = render(hubUi);
    expect(
      hub.getByRole("heading", { level: 1, name: /ikinci el araç devir istatistikleri/i })
    ).toBeInTheDocument();
    hub.unmount();

    const ilUi = await Page({ params: Promise.resolve({ il: "istanbul" }) });
    render(ilUi);
    expect(
      screen.getByRole("heading", { level: 1, name: "İstanbul ikinci el araç devir istatistikleri" })
    ).toBeInTheDocument();
  });
});
