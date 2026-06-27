import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ResultCard } from "./ResultCard";
import type { CalcResult } from "@/lib/api";

// price_valid_to uzak gelecekte → "eski fiyat" uyarısı tetiklenmesin (saat bağımsız).
const base: Omit<CalcResult, "total_ratio" | "current_tramer" | "value_with_tramer"> = {
  current_price: 500000,
  price_valid_from: "2026-06-01",
  price_valid_to: "2099-01-01",
  warnings: null,
};

describe("ResultCard", () => {
  it("shows 'Güncel değer' and hides the breakdown when no tramer applied", () => {
    render(<ResultCard result={{ ...base, total_ratio: 0, current_tramer: 0, value_with_tramer: 500000 }} />);
    expect(screen.getByText(/Güncel değer/i)).toBeInTheDocument();
    expect(screen.queryByText(/Tramersiz değeri/i)).toBeNull();
    expect(screen.queryByText(/Tramer etkisi/i)).toBeNull();
  });

  it("shows the tramer breakdown when a tramer is applied", () => {
    render(<ResultCard result={{ ...base, total_ratio: 0.25, current_tramer: 125000, value_with_tramer: 375000 }} />);
    expect(screen.getByText(/Tramersiz değeri/i)).toBeInTheDocument();
    expect(screen.getByText(/Tramer etkisi/i)).toBeInTheDocument();
    expect(screen.getByText(/375\.000/)).toBeInTheDocument();
  });
});
