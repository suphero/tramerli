import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Page from "@/app/hesapla/page";

vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012]),
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
  calculate: vi.fn(async () => ({
    current_price: 513536, total_ratio: 0.2562, current_tramer: 131598,
    value_with_tramer: 381938, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
  })),
  getPriceHistory: vi.fn(async () => []),
}));

async function selectFullVehicle() {
  await waitFor(() => screen.getByRole("option", { name: "2012" }));
  fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });
  fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
  fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));
  fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
  fireEvent.click(await screen.findByRole("option", { name: "147" }));
}

describe("Hesapla page", () => {
  beforeEach(() => { vi.clearAllMocks(); window.history.replaceState(null, "", "/hesapla"); });

  it("syncs the URL to the canonical leaf once a full vehicle is selected", async () => {
    render(<Page />);
    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });
    expect(window.location.pathname).toBe("/hesapla"); // partial
    await selectFullVehicle();
    await waitFor(() => expect(window.location.pathname).toBe("/hesapla/2012/alfa/147"));
  });

  it("auto-shows the result once a full vehicle is selected", async () => {
    render(<Page />);
    await selectFullVehicle();
    await waitFor(() => screen.getByText(/381\.938/));
  });

  it("adding a tramer row syncs the t param into the URL", async () => {
    render(<Page />);
    await selectFullVehicle();
    await waitFor(() => expect(window.location.pathname).toBe("/hesapla/2012/alfa/147"));

    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));
    fireEvent.change(screen.getByLabelText("Ay"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2024" } });
    fireEvent.change(screen.getByLabelText("Tutar"), { target: { value: "50000" } });

    await waitFor(() => expect(window.location.search).toContain("t=2024-01-01%3A50000"));
  });

  it("collapses the dropdowns to a compact vehicle name after selection, reopening with 'değiştir'", async () => {
    render(<Page />);
    await selectFullVehicle();
    await waitFor(() => expect(screen.getByText(/2012 ALFA 147/)).toBeInTheDocument());
    // Dropdowns hidden once the vehicle is chosen.
    expect(screen.queryByLabelText("Yıl")).toBeNull();
    // "değiştir" resets the selection and brings the dropdowns back.
    fireEvent.click(screen.getByRole("button", { name: /değiştir/i }));
    expect(screen.getByLabelText("Yıl")).toBeInTheDocument();
  });
});
