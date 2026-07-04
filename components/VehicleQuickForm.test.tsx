import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import { VehicleQuickForm } from "@/components/VehicleQuickForm";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));
vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012, 2011]),
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
}));

describe("VehicleQuickForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows a hint and does not navigate before a model is selected", async () => {
    render(<VehicleQuickForm />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.getByText("Model seçtiğinizde değerleme sayfası otomatik açılır.")
    ).toBeInTheDocument();

    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));

    expect(push).not.toHaveBeenCalled();
    // Marka seçimi getModels().then(setModels) tetikliyor — bekleyen async setState'i
    // act içinde boşalt (aksi halde "not wrapped in act" uyarısı).
    await act(async () => {});
  });

  it("navigates to the vehicle page as soon as a model is selected", async () => {
    render(<VehicleQuickForm />);

    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));

    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.click(await screen.findByRole("option", { name: "147" }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/hesapla/2012/alfa/147")
    );
  });
});
