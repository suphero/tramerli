import type { ReactElement } from "react";
import { formatCurrency, formatSignedPercent } from "@/lib/format";

export type PresetCardRow = { rank: number; label: string; price: number; realChange: number };
export type PresetCardProps = {
  title: string;
  axis: "reel" | "fiyat" | "yas";
  basis?: "enflasyon" | "usd";
  rows: PresetCardRow[];
  stampLabel: string;
};

const MAX_ROWS = 10;
// Satori'de text-overflow yok — etiket karakterle kırpılır.
const MAX_LABEL = 44;

// Satori şablonu: inline stil + her kapsayıcıda display:flex.
// Yükseklik bütçesi (630px): 40 üst pad + 34 wordmark + 14 + 40 başlık + 12 +
// 10×40 satır + ~38 damga + 32 alt pad ≈ 610.
export function buildPresetCard(p: PresetCardProps): ReactElement {
  const rows = p.rows.slice(0, MAX_ROWS);
  return (
    <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", backgroundColor: "#0A1D33", color: "#fff", padding: "40px 72px 32px", fontFamily: "IBM Plex Sans" }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 28, fontWeight: 700 }}>
        <span>Tramer</span><span style={{ color: "#C2912F" }}>li</span>
        <span style={{ marginLeft: "auto", fontSize: 20, fontWeight: 400, color: "#7E8DA3" }}>tramerli.com</span>
      </div>
      {/* CSS uppercase locale-bilmez (İ→I); Türkçe büyük harf JS'te. */}
      <div style={{ display: "flex", marginTop: 14, fontSize: 34, fontWeight: 700, letterSpacing: 0.5 }}>
        {p.title.toLocaleUpperCase("tr-TR")}
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, marginTop: 12 }}>
        {rows.map((r) => (
          <div key={r.rank} style={{ display: "flex", alignItems: "center", fontSize: 22, height: 40 }}>
            <span style={{ display: "flex", width: 44, color: "#C2912F", fontWeight: 700 }}>{r.rank}</span>
            <span style={{ display: "flex", flexGrow: 1, color: "#B9C6D8" }}>
              {r.label.length > MAX_LABEL ? `${r.label.slice(0, MAX_LABEL)}…` : r.label}
            </span>
            {p.axis === "reel" ? (
              // İşaret→renk kuralı FinderResultList ile aynı; tonlar koyu zemine uyarlı.
              <span style={{ display: "flex", fontWeight: 700, color: r.realChange < 0 ? "#F87171" : "#34D399" }}>
                {p.basis === "usd" ? "USD" : "reel"} {formatSignedPercent(r.realChange)}
              </span>
            ) : p.axis === "yas" ? (
              // Aynı işaret→renk kuralı; "reel" öneki yok — yaş farkı ölçüsü ayrı bir metrik.
              <span style={{ display: "flex", fontWeight: 700, color: r.realChange < 0 ? "#F87171" : "#34D399" }}>
                {formatSignedPercent(r.realChange)}
              </span>
            ) : (
              <span style={{ display: "flex", fontWeight: 700, color: "#fff" }}>{formatCurrency(r.price)}</span>
            )}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", fontSize: 18, color: "#7E8DA3", borderTop: "1px solid rgba(159,176,198,.25)", paddingTop: 16 }}>
        {p.stampLabel}
      </div>
    </div>
  );
}
