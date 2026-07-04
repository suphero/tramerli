import { describe, it, expect, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import Page from "@/app/page";

// Page -> Hero -> VehicleSelect mount'ta getYears().then(setYears) (async) yapıyor;
// testler onunla etkileşmiyor ama bekleyen setState act dışında kalmasın diye render
// sonrası bu tick'i boşaltıyoruz ("not wrapped in act" uyarısı).
const flushMount = () => act(async () => {});

// Hero artık VehicleQuickForm -> VehicleSelect içerdiği için Page render'ı
// useRouter + katalog/API'yi tetikler. Mock'la.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api", () => ({ getYears: vi.fn(async () => []) }));
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn(async () => []),
  getCatalogModels: vi.fn(async () => []),
}));
// BrowseByYear is an async Server Component — jsdom cannot execute async
// server components. Mock it out so the landing-page tests stay focused on
// Hero / TrustBand / FAQ / JSON-LD (BrowseByYear has its own test file).
vi.mock("@/components/BrowseByYear", () => ({
  BrowseByYear: () => null,
  BrandChips: () => null,
}));

describe("Landing page", () => {
  it("renders the hero and a CTA to /hesapla", async () => {
    render(<Page />);
    expect(screen.getByRole("heading", { name: /kaç para eder/i })).toBeInTheDocument();
    expect(screen.getByText(/Resmî TSB ve TÜİK verileriyle/i)).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /hesapla/i }).some((a) => a.getAttribute("href") === "/hesapla")
    ).toBe(true);
    await flushMount();
  });

  it("includes valuation-intent FAQ questions", async () => {
    render(<Page />);
    expect(screen.getByText("Araç değerleme nasıl yapılır?")).toBeInTheDocument();
    expect(
      screen.getByText("Arabamın güncel piyasa değerini nasıl öğrenirim?")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Tramer kaydı olan araç alınır mı?")
    ).toBeInTheDocument();
    await flushMount();
  });

  it("exposes Araç Değerleme in the WebApplication JSON-LD", async () => {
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
    await flushMount();
  });
});
