import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ResultCardBody } from "./ResultCard";
import type { CalcResult } from "@/lib/api";

// price_valid_to uzak gelecekte → "Güncel" (eski/stale değil).
const base: Omit<CalcResult, "total_ratio" | "current_tramer" | "value_with_tramer"> = {
  current_price: 500000,
  price_valid_from: "2026-06-01",
  price_valid_to: "2099-01-01",
  warnings: null,
};
const fresh: CalcResult = { ...base, total_ratio: 0, current_tramer: 0, value_with_tramer: 500000 };

describe("ResultCardBody", () => {
  it("shows 'Güncel değer' and hides the breakdown when no tramer applied", () => {
    render(<ResultCardBody result={fresh} />);
    expect(screen.getByText(/Güncel değer/i)).toBeInTheDocument();
    expect(screen.queryByText(/Tramersiz değeri/i)).toBeNull();
    expect(screen.queryByText(/Tramer etkisi/i)).toBeNull();
  });

  it("shows the tramerli value, labels, percent and warnings when a tramer is applied", () => {
    render(
      <ResultCardBody
        result={{
          current_price: 513536,
          total_ratio: 0.2562,
          current_tramer: 131598,
          value_with_tramer: 381938,
          price_valid_from: "2026-06-01",
          price_valid_to: "2099-01-01",
          warnings: ["tramer tarihi mevcut veriden eski"],
        }}
      />,
    );
    expect(screen.getByText("Aracınızın tramerli değeri")).toBeInTheDocument();
    expect(screen.getByText(/381\.938/)).toBeInTheDocument();
    expect(screen.getByText("Tramersiz değeri")).toBeInTheDocument();
    expect(screen.getByText(/Tramer etkisi/)).toBeInTheDocument();
    expect(screen.getByText(/25,6/)).toBeInTheDocument();
    expect(screen.getByText(/mevcut veriden eski/)).toBeInTheDocument();
  });

  it("reveals the TSB source and disclaimer from the RESMÎ TSB badge", () => {
    render(<ResultCardBody result={fresh} />);
    expect(screen.queryByText(/referans değerdir/i)).toBeNull(); // closed by default
    fireEvent.click(screen.getByRole("button", { name: "RESMÎ TSB" }));
    expect(screen.getByText(/TSB Kasko Değer Listesi/)).toBeInTheDocument();
    expect(screen.getByText(/referans değerdir/i)).toBeInTheDocument();
  });

  it("shows a green 'GÜNCEL' badge that reveals the validity window when the price is current", () => {
    render(<ResultCardBody result={fresh} />);
    expect(screen.getByText("Güncel değer")).toBeInTheDocument();
    expect(screen.queryByText(/için geçerli/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "GÜNCEL" }));
    expect(screen.getByText(/için geçerli/i)).toBeInTheDocument();
  });

  it("shows a 'GÜNCEL DEĞİL' badge and 'Son bilinen değer' wording when the data window is old", () => {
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
      />,
    );
    // Eskiyse "Güncel değer" yerine "Son bilinen değer".
    expect(screen.getByText("Son bilinen değer")).toBeInTheDocument();
    expect(screen.queryByText("Güncel değer")).toBeNull();
    expect(screen.queryByRole("button", { name: "GÜNCEL" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "GÜNCEL DEĞİL" }));
    expect(screen.getByText(/en güncel aya ait olmayabilir/i)).toBeInTheDocument();
  });
});
