import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Page from "@/app/hesapla/page";

vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012]),
  calculate: vi.fn(async () => ({
    current_price: 513536, total_ratio: 0.2562, current_tramer: 131598,
    value_with_tramer: 381938, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
  })),
  getPriceHistory: vi.fn(async () => []),
}));
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn(async () => [{ code: 3, name: "ALFA", slug: "alfa" }]),
  getCatalogModels: vi.fn(async () => [{ code: 210, name: "147", slug: "147" }]),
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

  it("auto-shows the result once a full vehicle is selected (no button click)", async () => {
    render(<Page />);
    await selectFullVehicle();
    await waitFor(() => screen.getByText(/381\.938/));
  });

  it("shows the Hesapla button only after a tramer row is added", async () => {
    render(<Page />);
    await selectFullVehicle();
    expect(screen.queryByRole("button", { name: /hesapla/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /hesapla/i })).toBeInTheDocument(),
    );
  });
});
