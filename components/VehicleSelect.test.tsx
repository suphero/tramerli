import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { VehicleSelect } from "@/components/VehicleSelect";

vi.mock("@/lib/api", () => ({
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
  getYears: vi.fn(async () => [2012, 2011]),
}));

describe("VehicleSelect", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cascades brand -> model -> year and reports the selection", async () => {
    const onChange = vi.fn();
    render(<VehicleSelect onChange={onChange} />);

    // brands load
    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));

    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "3" } });
    await waitFor(() => screen.getByRole("option", { name: "147" }));

    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "210" } });
    await waitFor(() => screen.getByRole("option", { name: "2012" }));

    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    expect(onChange).toHaveBeenLastCalledWith({
      brandCode: 3,
      modelCode: 210,
      year: 2012,
    });
  });
});
