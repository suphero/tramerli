import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ResultCardBody } from "./ResultCard";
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
    render(<ResultCardBody result={{ ...base, total_ratio: 0, current_tramer: 0, value_with_tramer: 500000 }} />);
    expect(screen.getByText(/Güncel değer/i)).toBeInTheDocument();
    expect(screen.queryByText(/Tramersiz değeri/i)).toBeNull();
    expect(screen.queryByText(/Tramer etkisi/i)).toBeNull();
  });

  it("shows the tramerli value, labels, percent, source block and warnings when a tramer is applied", () => {
    render(
      <ResultCardBody
        result={{
          current_price: 513536,
          total_ratio: 0.2562,
          current_tramer: 131598,
          value_with_tramer: 381938,
          price_valid_from: "2026-06-01",
          price_valid_to: "2026-07-01",
          warnings: ["tramer tarihi mevcut veriden eski"],
        }}
      />
    );
    expect(screen.getByText("Aracınızın tramerli değeri")).toBeInTheDocument();
    expect(screen.getByText(/381\.938/)).toBeInTheDocument();
    expect(screen.getByText("Tramersiz değeri")).toBeInTheDocument();
    expect(screen.getByText(/Tramer etkisi/)).toBeInTheDocument();
    expect(screen.getByText(/25,6/)).toBeInTheDocument();
    expect(screen.getByText(/referans değerdir/i)).toBeInTheDocument();
    expect(screen.getByText(/mevcut veriden eski/)).toBeInTheDocument();
    // The validity window for the current price is shown as an inclusive range.
    expect(
      screen.getByText(/1 Haziran 2026 .* 30 Haziran 2026 için geçerli/)
    ).toBeInTheDocument();
  });

  it("shows the stale-price alert when the latest data window is old", () => {
    render(
      <ResultCardBody
        result={{
          ...base,
          price_valid_from: "2020-01-01",
          price_valid_to: "2020-02-01",
          total_ratio: 0,
          current_tramer: 0,
          value_with_tramer: 500000,
        }}
      />
    );
    expect(screen.getByText(/en güncel aya ait olmayabilir/i)).toBeInTheDocument();
  });
});
