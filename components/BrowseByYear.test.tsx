import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { BrandChips } from "@/components/BrowseByYear";

const brands = Array.from({ length: 20 }, (_, i) => ({
  code: i,
  name: `Marka${i}`,
  slug: `marka-${i}`,
}));

describe("BrowseByYear / BrandChips", () => {
  it("renders all brand links (crawlable) with a 'Tümünü gör' toggle when > 12", () => {
    render(<BrandChips year={2026} brands={brands} />);
    // all 20 present in the DOM (collapsed ones are display:none, so query hidden too)
    expect(screen.getAllByRole("link", { hidden: true })).toHaveLength(20);
    expect(screen.getByRole("link", { name: "Marka0" })).toHaveAttribute("href", "/hesapla/2026/marka-0");
    expect(screen.getByRole("button", { name: /Tümünü gör/ })).toBeInTheDocument();
  });
});
