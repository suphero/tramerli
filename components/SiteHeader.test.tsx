import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SiteHeader } from "@/components/SiteHeader";

describe("SiteHeader", () => {
  it("links the wordmark to / and Hesapla to /hesapla", () => {
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: /tramerli/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /hesapla/i })).toHaveAttribute("href", "/hesapla");
  });

  it("links Piyasa to /bul", () => {
    render(<SiteHeader />);
    const links = screen.getAllByRole("link", { name: /piyasa/i });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toHaveAttribute("href", "/bul");
    }
  });
});
