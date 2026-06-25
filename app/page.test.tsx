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
});
