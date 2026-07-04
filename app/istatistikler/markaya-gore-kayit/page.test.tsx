import { render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { formatNumber, formatPercent, formatSignedPercent } from "@/lib/format";

// Varsayılan senaryo: bütünlük kuralı DEVREDE — Σ(markalar)+Diğer == _T tam
// (120+160+50=330), her iki dönem de mevcut (MoM hesaplanabilir). vi.mock
// hoisted olduğundan array literal doğrudan factory içinde tanımlanır.
vi.mock("@/lib/catalog", () => ({
  getBrandStatsSnapshot: vi.fn().mockResolvedValue([
    { name: "Toplam", code: "_T", period: 202605, value: 330 },
    { name: "FORD", code: "16750", period: 202605, value: 160 }, // lider
    { name: "BMW", code: "12640", period: 202605, value: 120 },
    { name: "Diğer", code: "_O", period: 202605, value: 50 },
    { name: "Toplam", code: "_T", period: 202604, value: 300 },
    { name: "FORD", code: "16750", period: 202604, value: 150 },
    { name: "BMW", code: "12640", period: 202604, value: 100 },
    { name: "Diğer", code: "_O", period: 202604, value: 50 },
    // TOGG: önceki dönemde satırı var, bu dönem yok — 0-dolgu + gerçek −%100 MoM sinyali
    // (isim-anahtarlı taban: statik liste yok, yalnız snapshot'ta görülen adlar).
    { name: "TOGG", code: "33430", period: 202604, value: 200 },
  ]),
}));

import Page, { metadata } from "./page";
import { getBrandStatsSnapshot } from "@/lib/catalog";

function ldScripts(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.innerHTML);
}

describe("markaya-gore-kayit sayfası", () => {
  it("metadata: canonical relative path, og:url matches, og image present", () => {
    expect(metadata.alternates?.canonical).toBe("/istatistikler/markaya-gore-kayit");
    expect(metadata.openGraph?.url).toBe("/istatistikler/markaya-gore-kayit");
    expect((metadata.openGraph?.images as { url: string }[])[0].url).toBeTruthy();
    expect(metadata.title).toMatch(/Markalara Göre Yeni Otomobil Kayıtları/);
  });

  it("H1 + breadcrumb + otomobil kapsamı notu render eder", async () => {
    const { container } = render(await Page());
    expect(
      screen.getByRole("heading", { level: 1, name: /markalara göre yeni otomobil kayıtları/i })
    ).toBeInTheDocument();
    // Breadcrumb: Ana sayfa → Piyasa → sayfa.
    expect(screen.getByRole("link", { name: "Ana sayfa" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Piyasa" })).toHaveAttribute("href", "/bul");
    // Dürüst kapsam cümlesi: yalnız otomobil, ticari araç/motosiklet hariç.
    expect(screen.getByText(/yalnızca otomobili kapsar/i)).toBeInTheDocument();
    expect(screen.getByText(/ticari araç.*motosiklet hariç/i)).toBeInTheDocument();
    void container;
  });

  it("üst kartlar: toplam otomobil kaydı (_T + MoM) ve lider marka", async () => {
    render(await Page());
    // 330 kayıt, +%10 MoM (330/300-1) — literal metin içine gömülü, fonksiyon eşleştirici kullanılır.
    expect(screen.getByText(formatNumber(330))).toBeInTheDocument();
    const expectedMom = `önceki aya göre ${formatSignedPercent(330 / 300 - 1)}`;
    expect(
      screen.getByText((_, el) => el?.textContent === expectedMom)
    ).toBeInTheDocument();
    // Lider marka FORD (160 kayıtla BMW'yi geçer) — kart + tablo satırı, ikisinde de görünür.
    expect(screen.getAllByText("FORD").length).toBeGreaterThan(0);
    expect(screen.getAllByText(formatNumber(160)).length).toBeGreaterThan(0);
  });

  it("tablo: markalar değere göre DESC sıralanır, Diğer en sonda ayrık satır (v1 davranışı geri), Toplam satır değil", async () => {
    render(await Page());
    const table = screen.getByRole("table");
    const names = within(table)
      .getAllByText(/^(FORD|BMW|Diğer)$/)
      .map((el) => el.textContent);
    expect(names).toEqual(["FORD", "BMW", "Diğer"]);
    expect(within(table).queryByText("Toplam")).not.toBeInTheDocument();
    // Diğer sıra numarası taşımaz — rank hücresi "—" (toplulaştırma satırı, sıralamaya girmez).
    const otherRow = within(table).getByText("Diğer").closest("tr") as HTMLElement;
    expect(within(otherRow).getAllByRole("cell")[0].textContent).toBe("—");
  });

  it("eksiksizlik (v1.1, isim-anahtarlı): tablo snapshot'ta görülen gerçek markalar + Diğer'i gösterir — statik liste yok", async () => {
    render(await Page());
    const table = screen.getByRole("table");
    // 1 başlık satırı + FORD + BMW + TOGG (0-dolgu) + Diğer = 5.
    expect(within(table).getAllByRole("row")).toHaveLength(5);
  });

  it("önceki dönemde vardı, bu dönem satırsız marka 0 ile ve markaların dibinde gösterilir (gerçek −%100 MoM)", async () => {
    render(await Page());
    const table = screen.getByRole("table");
    // TOGG: yalnız 202604'te satırı var, 202605'te yok → 0-dolgu, gerçek düşüş sinyali.
    const toggRow = within(table).getByText("TOGG").closest("tr") as HTMLElement;
    const cells = within(toggRow).getAllByRole("cell");
    expect(cells[2].textContent).toBe("0"); // kayıt
    expect(cells[4].textContent).toBe(formatSignedPercent(-1)); // gerçek −%100, "—" değil
    // 0'lı TOGG satırı değerli BMW satırından sonra; Diğer her zaman en sonda.
    const rows = within(table).getAllByRole("row");
    const idxOf = (name: string) => rows.findIndex((r) => within(r).queryByText(name) !== null);
    expect(idxOf("TOGG")).toBeGreaterThan(idxOf("BMW"));
    expect(idxOf("TOGG")).toBe(rows.length - 2);
    expect(idxOf("Diğer")).toBe(rows.length - 1);
  });

  it("Diğer 0-kuralından MUAF: değeri 0 olsa da toplulaştırma satırı tabloda kalır", async () => {
    vi.mocked(getBrandStatsSnapshot).mockResolvedValueOnce([
      { name: "Toplam", code: "_T", period: 202605, value: 280 }, // 160+120+0 == 280, showShare true
      { name: "FORD", code: "16750", period: 202605, value: 160 },
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "Diğer", code: "_O", period: 202605, value: 0 },
    ]);
    render(await Page());
    const table = screen.getByRole("table");
    const otherRow = within(table).getByText("Diğer").closest("tr") as HTMLElement;
    expect(within(otherRow).getAllByRole("cell")[2].textContent).toBe("0");
  });

  it("Diğer dipnotu: toplulaştırma açıklanır — 'listelenmez' iddiası YOK (satır v1'deki gibi tabloda)", async () => {
    render(await Page());
    const note = screen.getByText(/"Diğer".*toplulaştırılır/i);
    expect(note).toBeInTheDocument();
    expect(note.textContent).not.toMatch(/listelenmez/i);
  });

  it("0-satır kuralı dipnotu: bu ay kaydı olmayan markalar listelenmez", async () => {
    render(await Page());
    expect(screen.getByText(/bu ay kaydı olmayan markalar listelenmez/i)).toBeInTheDocument();
  });

  it("pay kolonu bütünlük kuralı DEVREDEyken render edilir (Σ+Diğer == _T)", async () => {
    render(await Page());
    const table = screen.getByRole("table");
    expect(within(table).getByRole("columnheader", { name: /pay/i })).toBeInTheDocument();
    // FORD payı 160/330; Diğer payı da _T paydasıyla gösterilir (50/330).
    expect(within(table).getByText(formatPercent(160 / 330))).toBeInTheDocument();
    expect(within(table).getByText(formatPercent(50 / 330))).toBeInTheDocument();
  });

  it("pay kolonu bütünlük kuralı DEVRE DIŞIYKEN (>%1 sapma) tamamen gizlenir", async () => {
    vi.mocked(getBrandStatsSnapshot).mockResolvedValueOnce([
      { name: "Toplam", code: "_T", period: 202605, value: 1000 }, // satır toplamı (160+120+50=330) çok uzak
      { name: "FORD", code: "16750", period: 202605, value: 160 },
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
    ]);
    // Bu senaryo brand-stats'ın bütünlük warn'ını BİLEREK tetikler — sustur (CI stderr
    // gürültüsü olmasın), sonra sinyalin gerçekten çalıştığını doğrula.
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(await Page());
    const table = screen.getByRole("table");
    expect(within(table).queryByRole("columnheader", { name: /pay/i })).not.toBeInTheDocument();
    expect(within(table).queryByText(formatPercent(160 / 1000))).not.toBeInTheDocument();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("boş snapshot → 'Veri hazırlanıyor' durumu (çökme yok)", async () => {
    vi.mocked(getBrandStatsSnapshot).mockResolvedValueOnce([]);
    render(await Page());
    expect(screen.getByText(/veri hazırlanıyor/i)).toBeInTheDocument();
  });

  it("D1 hatası → 'Veri hazırlanıyor' durumu (sayfa 500 vermez)", async () => {
    vi.mocked(getBrandStatsSnapshot).mockRejectedValueOnce(new Error("d1 down"));
    render(await Page());
    expect(screen.getByText(/veri hazırlanıyor/i)).toBeInTheDocument();
  });

  it("Dataset JSON-LD: isAccessibleForFree true, TÜİK creator, lisans iddiası yok", async () => {
    const { container } = render(await Page());
    const datasetJson = ldScripts(container).find((s) => s.includes('"@type":"Dataset"'));
    expect(datasetJson).toBeDefined();
    const dataset = JSON.parse(datasetJson as string) as Record<string, unknown>;
    expect(dataset.isAccessibleForFree).toBe(true);
    expect((dataset.creator as { name: string }).name).toContain("TÜİK");
    expect(dataset.license).toBeUndefined();
  });

  it("v1.1 madde 1: marka adı DOĞRUDAN snapshot'tan gelir — statik eşleme/çeviri yok", async () => {
    // Gerçek dünyada olmayan uydurma bir ad kullanılır: eğer statik bir
    // lib/tuik-brand-names.ts eşlemesi devrede olsaydı bu ad ya değişir ya da
    // düşerdi. Ham haliyle görünmesi, ekranın rows.name'e sadık kaldığını kanıtlar.
    vi.mocked(getBrandStatsSnapshot).mockResolvedValueOnce([
      { name: "Toplam", code: "_T", period: 202605, value: 300 },
      { name: "TESTMARKA-XYZ", code: "77777", period: 202605, value: 100 },
      { name: "BMW", code: "12640", period: 202605, value: 200 }, // lider (kart TESTMARKA-XYZ'yi de basmasın diye)
    ]);
    render(await Page());
    const table = screen.getByRole("table");
    expect(within(table).getByText("TESTMARKA-XYZ")).toBeInTheDocument();
  });

  it("genel yeni-kayıt sayfasına çapraz link render eder", async () => {
    render(await Page());
    expect(screen.getByRole("link", { name: /aylık yeni kayıt istatistikleri/i })).toHaveAttribute(
      "href",
      "/istatistikler/yeni-kayit"
    );
  });
});
