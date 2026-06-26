import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { TrustBand } from "@/components/landing/TrustBand";

describe("TrustBand", () => {
  it("shows the four trust signals", () => {
    render(<TrustBand />);
    expect(screen.getByText("Resmî kaynak")).toBeInTheDocument();
    expect(screen.getByText("Üyelik yok")).toBeInTheDocument();
    expect(screen.getByText("Satış baskısı yok")).toBeInTheDocument();
    expect(screen.getByText(/TSB kasko değer listesi/i)).toBeInTheDocument();
  });
});
