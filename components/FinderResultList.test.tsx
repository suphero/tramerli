import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { FinderResultList } from "@/components/FinderResultList";
import type { FinderRow } from "@/lib/catalog";

const row: FinderRow = {
  year: 2021,
  brand: { code: 1, name: "Toyota", slug: "toyota" },
  model: { code: 2, name: "Corolla", slug: "corolla" },
  current_price: 1290000,
  nominal_change: 0.48,
  real_change: 0.096,
  start_price: 870000,
  end_period: 202505,
  start_period: 202405,
};

describe("FinderResultList", () => {
  it("links each row to its hesapla page and shows reel change for reel axis", () => {
    render(<FinderResultList rows={[row]} axis="reel" />);
    const link = screen.getByRole("link", { name: /Toyota Corolla/ });
    expect(link).toHaveAttribute("href", "/hesapla/2021/toyota/corolla");
    expect(screen.getByText(/\+%9,6/)).toBeInTheDocument();
  });
  it("omits the change column for fiyat axis", () => {
    render(<FinderResultList rows={[row]} axis="fiyat" />);
    expect(screen.queryByText(/reel/i)).not.toBeInTheDocument();
  });
  it("shows 'USD' label when basis='usd'", () => {
    render(<FinderResultList rows={[row]} axis="reel" basis="usd" />);
    expect(screen.getByText(/USD/)).toBeInTheDocument();
  });
  it("shows 'reel' label when basis='enflasyon'", () => {
    render(<FinderResultList rows={[row]} axis="reel" basis="enflasyon" />);
    expect(screen.getByText(/reel/)).toBeInTheDocument();
  });
});
