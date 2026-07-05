// @vitest-environment node
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildPresetCard, type PresetCardRow } from "@/lib/og/preset-card";

const rows: PresetCardRow[] = Array.from({ length: 10 }, (_, i) => ({
  rank: i + 1,
  label: `202${i % 10} MARKA MODEL ${i + 1}`,
  price: 1_000_000 + i * 10_000,
  realChange: i % 2 === 0 ? 0.096 : -0.007,
}));

describe("buildPresetCard", () => {
  it("renders tr-TR uppercased title, brand chrome and the stamp", () => {
    const html = renderToStaticMarkup(
      buildPresetCard({ title: "Reel değerini en iyi koruyan araçlar", axis: "reel", rows, stampLabel: "Kaynak: TSB kasko + TÜİK TÜFE · Mayıs 2025 → Mayıs 2026" })
    );
    expect(html).toContain("REEL DEĞERİNİ EN İYİ KORUYAN ARAÇLAR"); // dotted İ
    expect(html).toContain("tramerli.com");
    expect(html).toContain("Kaynak: TSB kasko + TÜİK TÜFE · Mayıs 2025 → Mayıs 2026");
  });
  it("reel axis shows signed real % per row; fiyat axis shows currency", () => {
    const reel = renderToStaticMarkup(buildPresetCard({ title: "x", axis: "reel", rows, stampLabel: "s" }));
    expect(reel).toContain("reel +%9,6");
    expect(reel).toContain("reel −%0,7");
    expect(reel).not.toContain("₺1.000.000");
    const fiyat = renderToStaticMarkup(buildPresetCard({ title: "x", axis: "fiyat", rows, stampLabel: "s" }));
    expect(fiyat).toContain("₺1.000.000");
    expect(fiyat).not.toContain("reel +");
  });
  it("yas axis shows the signed drop % per row with NO 'reel' prefix", () => {
    const yasRows: PresetCardRow[] = [
      { rank: 1, label: "2024 MARKA MODEL", price: 0, realChange: -0.2 },
      { rank: 2, label: "2024 MARKA2 MODEL2", price: 0, realChange: 0.05 },
    ];
    const html = renderToStaticMarkup(
      buildPresetCard({ title: "x", axis: "yas", rows: yasRows, stampLabel: "s" })
    );
    expect(html).toContain("−%20");
    expect(html).not.toContain("reel −%20");
    expect(html).not.toContain("reel +");
  });

  it("caps at 10 rows defensively", () => {
    const many = [...rows, { rank: 11, label: "TAŞAN ARAÇ", price: 1, realChange: 0 }];
    const html = renderToStaticMarkup(buildPresetCard({ title: "x", axis: "fiyat", rows: many, stampLabel: "s" }));
    expect(html).not.toContain("TAŞAN ARAÇ");
  });
  it("truncates overlong labels with an ellipsis", () => {
    const long = [{ rank: 1, label: "A".repeat(60), price: 1, realChange: 0 }];
    const html = renderToStaticMarkup(buildPresetCard({ title: "x", axis: "fiyat", rows: long, stampLabel: "s" }));
    expect(html).toContain("A".repeat(44) + "…");
    expect(html).not.toContain("A".repeat(45));
  });

  it("usd basis kartında $ etiketi + TCMB damgası", () => {
    const html = renderToStaticMarkup(
      buildPresetCard({ title: "Dolar bazında değer koruyan araçlar", axis: "reel", basis: "usd",
        rows: [{ rank: 1, label: "2020 Ford Focus", price: 135000, realChange: -0.10 }],
        stampLabel: "Kaynak: TSB kasko + TCMB USD/TRY · Mayıs 2025 → Mayıs 2026" })
    );
    expect(html).toContain("USD");                 // "$/USD" etiketi
    expect(html).toContain("TCMB USD/TRY");
  });
});
