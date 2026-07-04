// @vitest-environment node
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildShareCard } from "@/lib/og/card";

const base = {
  year: 2020, brandName: "ALFA ROMEO", modelName: "GIULIA 2.0",
  valueWithTramer: 2464197, currentPrice: 2509465, currentTramer: 45268,
  totalRatio: 0.018, hasTramer: true, stale: false, periodLabel: "Haziran 2026",
};

describe("buildShareCard", () => {
  it("renders vehicle title, tramerli value and TSB source stamp", () => {
    const html = renderToStaticMarkup(buildShareCard(base));
    expect(html).toContain("2020 ALFA ROMEO GIULIA 2.0");
    expect(html).toContain("₺2.464.197");
    expect(html).toContain("ARACINIZIN TRAMERLİ DEĞERİ");
    expect(html).toContain("Tramer etkisi");
    expect(html).toContain("Kaynak: TSB Kasko Değer Listesi · Haziran 2026");
    expect(html).toContain("tramerli.com");
  });
  it("without tramer shows the base-value heading and no tramer line", () => {
    const html = renderToStaticMarkup(buildShareCard({ ...base, hasTramer: false, currentTramer: 0, totalRatio: 0, valueWithTramer: 2509465 }));
    expect(html).toContain("GÜNCEL DEĞER");
    expect(html).not.toContain("Tramer etkisi");
  });
  it("stale price switches heading to 'Son bilinen değer'", () => {
    const html = renderToStaticMarkup(buildShareCard({ ...base, hasTramer: false, stale: true }));
    expect(html).toContain("SON BİLİNEN DEĞER");
  });
});
