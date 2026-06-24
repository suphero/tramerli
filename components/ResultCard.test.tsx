import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultCard } from "@/components/ResultCard";

describe("ResultCard", () => {
  it("shows the tramerli value and warnings", () => {
    render(
      <ResultCard
        result={{
          current_price: 513536,
          total_ratio: 0.2562,
          current_tramer: 131598,
          tramerli_value: 381938,
          warnings: ["tramer tarihi mevcut veriden eski"],
        }}
      />
    );
    // Headline tramerli value (non-breaking spaces normalized via textContent match)
    expect(screen.getByText(/381\.938/)).toBeInTheDocument();
    expect(screen.getByText(/25,6/)).toBeInTheDocument();
    expect(screen.getByText(/mevcut veriden eski/)).toBeInTheDocument();
  });
});
