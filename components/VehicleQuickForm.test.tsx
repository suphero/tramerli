import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import { VehicleQuickForm } from "@/components/VehicleQuickForm";

const assign = vi.fn();
vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012, 2011]),
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
}));

describe("VehicleQuickForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("location", { assign });
  });
  afterEach(() => vi.unstubAllGlobals());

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

    expect(assign).not.toHaveBeenCalled();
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
      expect(assign).toHaveBeenCalledWith("/hesapla/2012/alfa/147")
    );
  });

  it("accepts a new selection when the browser restores the page on Back", async () => {
    render(<VehicleQuickForm />);

    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.click(await screen.findByRole("option", { name: "147" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Hesaplanıyor…");

    fireEvent(window, new Event("pageshow"));
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.click(await screen.findByRole("option", { name: "147" }));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
  });
  it("navigates again when the visitor stops the page load and picks another model", async () => {
    render(<VehicleQuickForm />);

    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.click(await screen.findByRole("option", { name: "147" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Hesaplanıyor…");

    // Tarayıcı, yüklemenin durdurulduğunu bildirmez.
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2011" } });
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.click(await screen.findByRole("option", { name: "147" }));
    await waitFor(() => expect(assign.mock.calls).toEqual([["/hesapla/2012/alfa/147"], ["/hesapla/2011/alfa/147"]]));
  });
});
