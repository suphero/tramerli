import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { AgeResultList } from "@/components/AgeResultList";
import type { AgeModelRow, AgeBrandRow } from "@/lib/api";

const modelRow: AgeModelRow = {
  to_year: 2024,
  from_year: 2022,
  brand: { code: 1, name: "Toyota", slug: "toyota" },
  model: { code: 2, name: "Corolla", slug: "corolla" },
  price: 1200000,
  drop_amount: -200000,
  drop_ratio: -0.2,
};

const gainerRow: AgeModelRow = {
  ...modelRow,
  brand: { code: 3, name: "Fiat", slug: "fiat" },
  model: { code: 4, name: "Egea", slug: "egea" },
  drop_amount: 50000,
  drop_ratio: 0.05,
};

const brandRow: AgeBrandRow = {
  brand: { code: 1, name: "Toyota", slug: "toyota" },
  model_count: 3,
  max_to_year: 2024,
  drop_amount: -150000,
  drop_ratio: -0.15,
};

describe("AgeResultList", () => {
  it("renders a model row linking to the leaf page with the year pair + signed drop", () => {
    render(<AgeResultList rows={[modelRow]} level="model" metric="oran" />);
    const link = screen.getByRole("link", { name: /Toyota Corolla/ });
    expect(link).toHaveAttribute("href", "/hesapla/2024/toyota/corolla");
    expect(screen.getByText(/2024 Toyota Corolla/)).toBeInTheDocument();
    expect(screen.getByText("2022 → 2024")).toBeInTheDocument();
    const drop = screen.getByText("−%20,00");
    expect(drop).toBeInTheDocument();
    expect(drop.className).toContain("text-destructive");
  });

  it("colors a positive (value-gaining) drop green", () => {
    render(<AgeResultList rows={[gainerRow]} level="model" metric="oran" />);
    const drop = screen.getByText("+%5,00");
    expect(drop.className).toContain("text-[#1F7A54]");
  });

  it("renders a brand row linking to the brand hub with a model-count badge (median values)", () => {
    render(<AgeResultList rows={[brandRow]} level="marka" metric="oran" />);
    const link = screen.getByRole("link", { name: /Toyota/ });
    expect(link).toHaveAttribute("href", "/hesapla/2024/toyota");
    expect(screen.getByText("3 model")).toBeInTheDocument();
    expect(screen.getByText("−%15,00")).toBeInTheDocument();
  });

  it("shows the same empty state as FinderResultList when there are no rows", () => {
    render(<AgeResultList rows={[]} level="model" metric="oran" />);
    expect(
      screen.getByText("Şu an gösterilecek sonuç yok. Lütfen daha sonra tekrar deneyin.")
    ).toBeInTheDocument();
  });
});

it("tutar seçiliyken yalnız tutar görünür, oran görünmez", () => {
  render(<AgeResultList rows={[modelRow]} level="model" metric="tutar" />);
  expect(screen.getByText("−₺200.000")).toBeInTheDocument();
  expect(screen.queryByText(/−%20/)).toBeNull();
});

it("oran seçiliyken tutar görünmez", () => {
  render(<AgeResultList rows={[modelRow]} level="model" metric="oran" />);
  expect(screen.queryByText(/₺200\.000/)).toBeNull();
});

it("sıfır fark satırında 'fark yok' yazar, +%0 yazmaz", () => {
  const zeroRow = { ...modelRow, drop_amount: 0, drop_ratio: 0 };
  render(<AgeResultList rows={[zeroRow]} level="model" metric="oran" />);
  expect(screen.getByText("fark yok")).toBeInTheDocument();
  expect(screen.queryByText(/%0/)).toBeNull();
});
