import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getProvinceSnapshot: vi.fn().mockResolvedValue([{ code: "TR100", period: 202605, value: 15000 }]),
  getStatsSeries: vi.fn().mockResolvedValue([
    { period: 202604, value: 182034 },
    { period: 202605, value: 159623 },
  ]),
  getBrandStatsSnapshot: vi.fn().mockResolvedValue([
    { name: "Toplam", code: "_T", period: 202605, value: 330 },
    { name: "FORD", code: "16750", period: 202605, value: 160 }, // lider
    { name: "BMW", code: "12640", period: 202605, value: 120 },
    { name: "Diğer", code: "_O", period: 202605, value: 50 },
  ]),
}));

import Page, { metadata } from "./page";
import { getStatsSeries, getBrandStatsSnapshot } from "@/lib/catalog";
import { STAT_PAGES } from "@/lib/stats-pages";
import { FINDER_PRESETS } from "@/lib/presets";

describe("bul çatı hub'ı", () => {
  it("metadata: og:url matches canonical and og image is present", () => {
    expect(metadata.alternates?.canonical).toBe("/bul");
    expect(metadata.openGraph?.url).toBe("/bul");
    expect((metadata.openGraph?.images as { url: string }[])[0].url).toBeTruthy();
  });

  it("renders both sections: Araç Bulucu listeleri + Türkiye oto istatistikleri", async () => {
    const ui = await Page();
    render(ui);
    expect(screen.getByRole("heading", { level: 1, name: /araç piyasası/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /araç bulucu listeleri/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /türkiye oto istatistikleri/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /yeni kayıt/i })).toHaveAttribute("href", "/istatistikler/yeni-kayit");
    expect(screen.getByRole("link", { name: /ikinci el.*devir/i })).toHaveAttribute("href", "/istatistikler/ikinci-el-devir");
    expect(screen.getAllByText("159.623").length).toBeGreaterThan(0);
  });

  it("stats section hidden when there is no data", async () => {
    // Döngü STAT_PAGES'teki her metrik için bir kez çağırıyor; kalıcı
    // `mockResolvedValue` diğer testlere sızardı — uzunluğa bağlı Once zinciri.
    for (let i = 0; i < STAT_PAGES.length; i++) vi.mocked(getStatsSeries).mockResolvedValueOnce([]);
    const ui = await Page();
    render(ui);
    expect(screen.queryByRole("heading", { name: /türkiye oto istatistikleri/i })).toBeNull();
  });

  it("renders every finder preset as a link to its list", async () => {
    const ui = await Page();
    render(ui);
    for (const p of FINDER_PRESETS) {
      expect(screen.getByRole("link", { name: new RegExp(p.menuTitle, "i") })).toHaveAttribute(
        "href",
        `/bul/${p.slug}`
      );
    }
  });

  it("groups finder presets under three headings by axis", async () => {
    const ui = await Page();
    render(ui);
    expect(
      screen.getByRole("heading", { name: /reel değer \(son 12 ay, tüfe düzeltmeli\)/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /yaşa göre değer kaybı \(model yılı farkı\)/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^güncel değer$/i })).toBeInTheDocument();
    // Spec: her grup başlığı tek satır açıklamalı.
    expect(screen.getByText(/tsb kasko değerleri karşılaştırılır/i)).toBeInTheDocument();
  });

  it("badges the four 'yas' axis presets with a 'yaş' label", async () => {
    const ui = await Page();
    render(ui);
    const yasPresets = FINDER_PRESETS.filter((p) => p.axis === "yas");
    expect(yasPresets).toHaveLength(4);
    expect(screen.getAllByText("yaş")).toHaveLength(4);
  });
});

it("istatistik alanında illere göre devir kartı yeni sayfaya linkler", async () => {
  render(await Page());
  const card = screen.getByRole("link", { name: /İllere göre devir/ });
  expect(card).toHaveAttribute("href", "/istatistikler/illere-gore-devir");
  expect(card.textContent).toContain("81 il");
});

describe("markaya göre kayıt kartı", () => {
  it("lider marka + değeri + dönem + otomobil etiketiyle render eder, sayfaya linkler", async () => {
    render(await Page());
    const card = screen.getByRole("link", { name: /MARKAYA GÖRE KAYIT/ });
    expect(card).toHaveAttribute("href", "/istatistikler/markaya-gore-kayit");
    expect(card.textContent).toContain("Mayıs 2026");
    expect(card.textContent).toContain("FORD");
    expect(card.textContent).toContain("160");
    expect(card.textContent).toMatch(/otomobil/i);
  });

  it("marka snapshot boşsa kart render edilmez", async () => {
    vi.mocked(getBrandStatsSnapshot).mockResolvedValueOnce([]);
    render(await Page());
    expect(screen.queryByRole("link", { name: /MARKAYA GÖRE KAYIT/ })).toBeNull();
  });
});
