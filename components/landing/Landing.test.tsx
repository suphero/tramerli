import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { WhyTramerli } from "@/components/landing/WhyTramerli";
import { ClosingCTA } from "@/components/landing/ClosingCTA";

describe("Landing sections", () => {
  it("Hero shows the headline and a CTA to /hesapla", () => {
    render(<Hero />);
    expect(screen.getByRole("heading", { name: /kaç para eder/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ücretsiz hesapla/i })).toHaveAttribute("href", "/hesapla");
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
