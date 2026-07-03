import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/components/ProvinceSection", () => ({
  ProvinceSection: vi.fn(async () => (
    <section aria-label="İllere göre devir">harita-mock</section>
  )),
}));

import Page, { metadata } from "./page";
import { ProvinceSection } from "@/components/ProvinceSection";

describe("illere-gore-devir sayfası", () => {
  it("metadata: canonical relative path, og:url matches, og image present", () => {
    expect(metadata.alternates?.canonical).toBe("/istatistikler/illere-gore-devir");
    expect(metadata.openGraph?.url).toBe("/istatistikler/illere-gore-devir");
    expect((metadata.openGraph?.images as { url: string }[])[0].url).toBeTruthy();
  });

  it("H1 + bölüm + çapraz linkler + Dataset JSON-LD render eder", async () => {
    const { container } = render(await Page());
    expect(
      screen.getByRole("heading", { level: 1, name: /İllere göre ikinci el araç devir/ })
    ).toBeInTheDocument();
    expect(screen.getByText("harita-mock")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Türkiye toplamı/ })
    ).toHaveAttribute("href", "/istatistikler/ikinci-el-devir");
    const script = container.querySelector('script[type="application/ld+json"]');
    const data = JSON.parse(script!.textContent!);
    expect(data["@type"]).toBe("Dataset");
    expect(data.spatialCoverage.name).toContain("81 il");
  });

  it("bölüm null ise 'Veri hazırlanıyor' gösterir", async () => {
    vi.mocked(ProvinceSection).mockResolvedValueOnce(null as never);
    render(await Page());
    expect(screen.getByText(/veri hazırlanıyor/i)).toBeInTheDocument();
  });
});
