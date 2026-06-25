import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import Page from "@/app/page";

describe("Landing page", () => {
  it("renders the hero and a CTA to /hesapla", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { name: /kaç para eder/i })).toBeInTheDocument();
    expect(screen.getByText(/Ücretsiz Araç Değerleme/i)).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /hesapla/i }).some((a) => a.getAttribute("href") === "/hesapla")
    ).toBe(true);
  });

  it("includes valuation-intent FAQ questions", () => {
    render(<Page />);
    expect(screen.getByText("Araç değerleme nasıl yapılır?")).toBeInTheDocument();
    expect(
      screen.getByText("Arabamın güncel piyasa değerini nasıl öğrenirim?")
    ).toBeInTheDocument();
  });

  it("exposes Araç Değerleme in the WebApplication JSON-LD", () => {
    const { container } = render(<Page />);
    const ld = Array.from(
      container.querySelectorAll('script[type="application/ld+json"]')
    )
      .map((s) => s.innerHTML)
      .join("");
    expect(ld).toContain('"alternateName":"Araç Değerleme"');
    // Benzersiz alt-dizi: "tramer düşülmüş ..." yalnızca WebApplication
    // description'ında geçer; FAQ cevapları "aracınızın güncel piyasa değerini"
    // dediği için bu assertion description'ı gerçekten WebApplication'a bağlar.
    expect(ld).toContain("tramer düşülmüş güncel piyasa değerini");
  });
});
