import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/api", () => ({
  calculate: vi.fn(async () => ({
    current_price: 1650000, total_ratio: 0, current_tramer: 0,
    value_with_tramer: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
  })),
}));
import { VehicleCalculator } from "./VehicleCalculator";
import { calculate } from "@/lib/api";

it("calculates for the fixed car using its codes", async () => {
  render(<VehicleCalculator year={2020} brand={{ code: 3, name: "BMW" }} model={{ code: 520, name: "520I" }} />);
  fireEvent.click(screen.getByRole("button", { name: /hesapla/i }));
  await waitFor(() => expect(calculate).toHaveBeenCalledWith(
    expect.objectContaining({ brand_code: 3, model_code: 520, year: 2020 })));
});
