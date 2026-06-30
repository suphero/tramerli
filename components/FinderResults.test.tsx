import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { FinderResults } from "@/components/FinderResults";
import type { FinderRow } from "@/lib/catalog";

function rowsOf(n: number): FinderRow[] {
  return Array.from({ length: n }, (_, i) => ({
    year: 2021,
    brand: { code: i, name: `Marka${i}`, slug: `marka-${i}` },
    model: { code: 1, name: "Model", slug: "model" },
    current_price: 1_000_000,
    nominal_change: 0.1,
    real_change: 0.05,
    start_price: 900_000,
    end_period: 202605,
    start_period: 202505,
  }));
}

describe("FinderResults", () => {
  it("shows 'Daha fazla göster' and all rows when the first page is full (25)", () => {
    render(<FinderResults initialRows={rowsOf(25)} axis="fiyat" sort="price_desc" />);
    expect(screen.getByRole("button", { name: /Daha fazla göster/ })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(25);
  });

  it("hides the button when the first page is short (< 25)", () => {
    render(<FinderResults initialRows={rowsOf(3)} axis="fiyat" sort="price_desc" />);
    expect(screen.queryByRole("button", { name: /Daha fazla göster/ })).toBeNull();
  });
});
