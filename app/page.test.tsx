import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Page from "@/app/page";

vi.mock("@/lib/api", () => ({
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
  getYears: vi.fn(async () => [2012]),
  calculate: vi.fn(async () => ({
    current_price: 513536,
    total_ratio: 0.2562,
    current_tramer: 131598,
    tramerli_value: 381938,
    warnings: null,
  })),
}));

describe("Calculator page", () => {
  beforeEach(() => vi.clearAllMocks());

  it("selects a vehicle, calculates, and shows the result", async () => {
    render(<Page />);

    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));
    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "3" } });
    await waitFor(() => screen.getByRole("option", { name: "147" }));
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "210" } });
    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    fireEvent.click(screen.getByRole("button", { name: /hesapla/i }));

    await waitFor(() => screen.getByText(/381\.938/));
    expect(screen.getByText(/381\.938/)).toBeInTheDocument();
  });

  it("keeps Hesapla disabled until a full vehicle is selected", async () => {
    render(<Page />);
    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));
    expect(screen.getByRole("button", { name: /hesapla/i })).toBeDisabled();
  });

  it("clears the result when the vehicle selection changes after calculation", async () => {
    render(<Page />);

    // Select full vehicle
    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));
    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "3" } });
    await waitFor(() => screen.getByRole("option", { name: "147" }));
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "210" } });
    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    // Calculate
    fireEvent.click(screen.getByRole("button", { name: /hesapla/i }));
    await waitFor(() => screen.getByText(/381\.938/));
    expect(screen.getByText(/381\.938/)).toBeInTheDocument();

    // Change brand — result must disappear
    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "" } });
    expect(screen.queryByText(/381\.938/)).toBeNull();
  });
});
