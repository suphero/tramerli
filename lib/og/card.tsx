import type { ReactElement } from "react";
import { formatCurrency, formatPercent } from "@/lib/format";

export type ShareCardProps = {
  year: number; brandName: string; modelName: string;
  valueWithTramer: number; currentPrice: number; currentTramer: number; totalRatio: number;
  hasTramer: boolean; stale: boolean; periodLabel: string;
};

// Satori şablonu: inline stil + her kapsayıcıda display:flex (Satori kısıtı).
// ResultCard'la aynı dürüstlük kuralları: bayat fiyat "Son bilinen değer" der.
export function buildShareCard(p: ShareCardProps): ReactElement {
  const heading = p.hasTramer
    ? "Aracınızın tramerli değeri"
    : p.stale ? "Son bilinen değer" : "Güncel değer";
  return (
    <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", backgroundColor: "#0A1D33", color: "#fff", padding: "56px 72px", fontFamily: "IBM Plex Sans" }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 34, fontWeight: 700 }}>
        <span>Tramer</span><span style={{ color: "#C2912F" }}>li</span>
        <span style={{ marginLeft: "auto", fontSize: 22, fontWeight: 400, color: "#7E8DA3" }}>tramerli.com</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: 30, color: "#B9C6D8" }}>
          {p.year} {p.brandName} {p.modelName}
        </div>
        {/* CSS uppercase locale-bilmez (İ→I); Türkçe büyük harf JS'te */}
        <div style={{ display: "flex", marginTop: 18, fontSize: 22, letterSpacing: 2, color: "#7E8DA3" }}>{heading.toLocaleUpperCase("tr-TR")}</div>
        <div style={{ display: "flex", marginTop: 6, fontSize: 96, fontWeight: 700, color: "#fff" }}>
          {formatCurrency(p.valueWithTramer)}
        </div>
        {p.hasTramer && (
          <div style={{ display: "flex", marginTop: 14, fontSize: 26, color: "#B9C6D8" }}>
            <span>Tramersiz {formatCurrency(p.currentPrice)}</span>
            <span style={{ marginLeft: 24, color: "#E2A23B" }}>
              Tramer etkisi −{formatCurrency(p.currentTramer)} ({formatPercent(p.totalRatio)})
            </span>
          </div>
        )}
      </div>
      <div style={{ display: "flex", fontSize: 20, color: "#7E8DA3", borderTop: "1px solid rgba(159,176,198,.25)", paddingTop: 20 }}>
        Kaynak: TSB Kasko Değer Listesi · {p.periodLabel}
      </div>
    </div>
  );
}
