import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GuideCtaCard } from "@/components/GuideCtaCard";

describe("GuideCtaCard", () => {
  it("shows the lead and links to /hesapla", () => {
    render(<GuideCtaCard lead="Aracın kaç eder, hesapla." />);
    expect(screen.getByText("Aracın kaç eder, hesapla.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /ücretsiz hesapla/i })
    ).toHaveAttribute("href", "/hesapla");
  });
});
