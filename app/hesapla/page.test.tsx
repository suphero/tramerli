import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Page from "@/app/hesapla/page";

vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012]),
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
  calculate: vi.fn(async () => ({
    current_price: 513536,
    total_ratio: 0.2562,
    current_tramer: 131598,
    tramerli_value: 381938,
    price_valid_from: "2026-06-01",
    price_valid_to: "2026-07-01",
    warnings: null,
  })),
}));

describe("Hesapla page", () => {
  beforeEach(() => vi.clearAllMocks());

  it("selects a vehicle (year first), calculates, and shows the result", async () => {
    render(<Page />);
    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    // Marka & Model are searchable comboboxes: open, then pick an option.
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.click(await screen.findByRole("option", { name: "147" }));

    fireEvent.click(screen.getByRole("button", { name: /hesapla/i }));
    await waitFor(() => screen.getByText(/381\.938/));
    expect(screen.getByText("Aracınızın tramerli değeri")).toBeInTheDocument();
  });

  it("keeps Hesapla disabled until a full vehicle is selected", async () => {
    render(<Page />);
    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    expect(screen.getByRole("button", { name: /hesapla/i })).toBeDisabled();
  });
});
