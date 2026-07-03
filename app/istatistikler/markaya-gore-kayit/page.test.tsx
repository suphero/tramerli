import { render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { formatNumber, formatPercent, formatSignedPercent } from "@/lib/format";

// Varsayılan senaryo: bütünlük kuralı DEVREDE — Σ(markalar)+Diğer == _T tam
// (120+160+50=330), her iki dönem de mevcut (MoM hesaplanabilir). vi.mock
// hoisted olduğundan array literal doğrudan factory içinde tanımlanır.
vi.mock("@/lib/catalog", () => ({
  getBrandStatsSnapshot: vi.fn().mockResolvedValue([
    { code: "_T", period: 202605, value: 330 },
    { code: "16750", period: 202605, value: 160 }, // FORD — lider
    { code: "12640", period: 202605, value: 120 }, // BMW
    { code: "_O", period: 202605, value: 50 }, // Diğer
    { code: "_T", period: 202604, value: 300 },
    { code: "16750", period: 202604, value: 150 },
    { code: "12640", period: 202604, value: 100 },
    { code: "_O", period: 202604, value: 50 },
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

  it("tablo: markalar değere göre DESC sıralanır, Diğer en sonda ayrık, Toplam satır değil", async () => {
    render(await Page());
    const table = screen.getByRole("table");
    const names = within(table)
      .getAllByText(/^(FORD|BMW|Diğer)$/)
      .map((el) => el.textContent);
    expect(names).toEqual(["FORD", "BMW", "Diğer"]);
    expect(within(table).queryByText("Toplam")).not.toBeInTheDocument();
  });

  it("eksiksizlik: tablo her zaman tam 56 marka satırı + Diğer (0'lılar dahil, pinli)", async () => {
    render(await Page());
    const table = screen.getByRole("table");
    // 1 başlık satırı + 56 marka + 1 Diğer = 58.
    expect(within(table).getAllByRole("row")).toHaveLength(58);
  });

  it("snapshot'ta olmayan marka 0 ile ve dipte gösterilir (MoM '—')", async () => {
    render(await Page());
    const table = screen.getByRole("table");
    // TOGG mock snapshot'ta yok → 0-dolgu satırı.
    const toggRow = within(table).getByText("TOGG").closest("tr") as HTMLElement;
    const cells = within(toggRow).getAllByRole("cell");
    expect(cells[2].textContent).toBe("0"); // kayıt
    expect(cells[4].textContent).toBe("—"); // MoM: iki dönemde de satırı yok
    // Dipte: 0'lı TOGG satırı, değerli BMW satırından sonra gelir.
    const rows = within(table).getAllByRole("row");
    const idxOf = (name: string) => rows.findIndex((r) => within(r).queryByText(name) !== null);
    expect(idxOf("TOGG")).toBeGreaterThan(idxOf("BMW"));
    // Diğer yine en sonda (son veri satırı).
    expect(idxOf("Diğer")).toBe(rows.length - 1);
  });

  it("tablo altında 0-kayıt açıklama notu render edilir", async () => {
    render(await Page());
    expect(screen.getByText(/hiç kaydı olmayan markalar 0 ile gösterilir/i)).toBeInTheDocument();
  });

  it("pay kolonu bütünlük kuralı DEVREDEyken render edilir (Σ+Diğer == _T)", async () => {
    render(await Page());
    const table = screen.getByRole("table");
    expect(within(table).getByRole("columnheader", { name: /pay/i })).toBeInTheDocument();
    // FORD payı 160/330.
    expect(within(table).getByText(formatPercent(160 / 330))).toBeInTheDocument();
  });

  it("pay kolonu bütünlük kuralı DEVRE DIŞIYKEN (>%1 sapma) tamamen gizlenir", async () => {
    vi.mocked(getBrandStatsSnapshot).mockResolvedValueOnce([
      { code: "_T", period: 202605, value: 1000 }, // satır toplamı (160+120+50=330) çok uzak
      { code: "16750", period: 202605, value: 160 },
      { code: "12640", period: 202605, value: 120 },
      { code: "_O", period: 202605, value: 50 },
    ]);
    render(await Page());
    const table = screen.getByRole("table");
    expect(within(table).queryByRole("columnheader", { name: /pay/i })).not.toBeInTheDocument();
    expect(within(table).queryByText(formatPercent(160 / 1000))).not.toBeInTheDocument();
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

  it("genel yeni-kayıt sayfasına çapraz link render eder", async () => {
    render(await Page());
    expect(screen.getByRole("link", { name: /aylık yeni kayıt istatistikleri/i })).toHaveAttribute(
      "href",
      "/istatistikler/yeni-kayit"
    );
  });
});
