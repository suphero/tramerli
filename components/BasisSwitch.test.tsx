import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { BasisSwitch } from "./BasisSwitch";

describe("BasisSwitch", () => {
  it("koruyan slug'da Enflasyon+USD linkleri, aktif aria-current", () => {
    render(<BasisSwitch slug="reel-degerini-koruyan-araclar" />);
    const enf = screen.getByRole("link", { name: "Enflasyon" });
    expect(enf).toHaveAttribute("aria-current", "page");
    const usd = screen.getByRole("link", { name: "USD" });
    expect(usd).toHaveAttribute("href", "/bul/dolar-bazinda-deger-koruyan-araclar");
  });

  it("reel olmayan slug'da hiçbir şey render etmez", () => {
    const { container } = render(<BasisSwitch slug="en-yuksek-degerli-araclar" />);
    expect(container).toBeEmptyDOMElement();
  });
});
