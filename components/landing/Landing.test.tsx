import { describe, it, expect, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { WhyTramerli } from "@/components/landing/WhyTramerli";
import { ClosingCTA } from "@/components/landing/ClosingCTA";

// Hero artık VehicleQuickForm -> VehicleSelect içeriyor; bu da
// useRouter + katalog/API çağırıyor. Hepsini mock'la.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api", () => ({ getYears: vi.fn(async () => []) }));
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn(async () => []),
  getCatalogModels: vi.fn(async () => []),
}));

describe("Landing sections", () => {
  it("Hero shows the headline, the vehicle form, and the tramer note", async () => {
    render(<Hero />);
    expect(screen.getByRole("heading", { name: /kaç para eder/i })).toBeInTheDocument();
    // Form artık butonsuz; yıl seçimiyle render olduğunu doğrula.
    expect(screen.getByLabelText("Yıl")).toBeInTheDocument();
    expect(screen.getByText(/açılan sayfada ekleyebilirsiniz/i)).toBeInTheDocument();
    // Eski metin-link CTA kaldırıldı.
    expect(screen.queryByRole("link", { name: /ücretsiz hesapla/i })).toBeNull();
    // Hero içindeki VehicleSelect mount'ta getYears().then(setYears) yapıyor —
    // bekleyen async setState'i act içinde boşalt ("not wrapped in act" uyarısı).
    await act(async () => {});
  });
  it("HowItWorks lists the three steps", () => {
    render(<HowItWorks />);
    expect(screen.getByText(/Aracınızı seçin/i)).toBeInTheDocument();
    expect(screen.getByText(/Tramerinizi girin/i)).toBeInTheDocument();
    expect(screen.getByText(/Değerini görün/i)).toBeInTheDocument();
  });
  it("WhyTramerli explains the source and the reference disclaimer", () => {
    render(<WhyTramerli />);
    expect(screen.getByText(/TSB/)).toBeInTheDocument();
    expect(screen.getByText(/referans değerdir/i)).toBeInTheDocument();
  });
  it("ClosingCTA links to /hesapla", () => {
    render(<ClosingCTA />);
    expect(screen.getByRole("link", { name: /aracımı hesapla/i })).toHaveAttribute("href", "/hesapla");
  });
});
