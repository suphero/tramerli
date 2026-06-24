import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import { VehicleSelect } from "@/components/VehicleSelect";

vi.mock("@/lib/api", () => ({
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }, { code: 7, name: "BMW" }]),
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

  // #2 — getModels rejection shows inline error and keeps model list empty
  it("shows inline error and empty model list when getModels rejects", async () => {
    const { getModels } = await import("@/lib/api");
    vi.mocked(getModels).mockRejectedValueOnce(new Error("network error"));

    const onChange = vi.fn();
    render(<VehicleSelect onChange={onChange} />);

    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));
    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "3" } });

    await waitFor(() => screen.getByRole("alert"));

    expect(screen.getByRole("alert")).toBeInTheDocument();
    // Model select should have no model options (only the placeholder)
    const modelSelect = screen.getByLabelText("Model");
    const modelOptions = Array.from(modelSelect.querySelectorAll("option")).filter(
      (o) => o.value !== ""
    );
    expect(modelOptions).toHaveLength(0);
  });

  // #3 — race guard: resolving brand-A models after brand-B should not overwrite brand-B
  // Implemented via useRef counter; deterministic test included below.
  it("ignores stale getModels resolution when brand changes rapidly (race guard)", async () => {
    const { getModels } = await import("@/lib/api");

    // Set up two deferred promises; resolve A's AFTER B's
    let resolveA!: (v: { code: number; name: string }[]) => void;
    let resolveB!: (v: { code: number; name: string }[]) => void;
    const promiseA = new Promise<{ code: number; name: string }[]>((res) => { resolveA = res; });
    const promiseB = new Promise<{ code: number; name: string }[]>((res) => { resolveB = res; });

    vi.mocked(getModels)
      .mockReturnValueOnce(promiseA)   // first call → brand A
      .mockReturnValueOnce(promiseB);  // second call → brand B

    const onChange = vi.fn();
    render(<VehicleSelect onChange={onChange} />);

    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));

    // Select brand A (code 3)
    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "3" } });
    // Immediately switch to brand B (code 7)
    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "7" } });

    // Resolve B first, then A
    await act(async () => {
      resolveB([{ code: 999, name: "BrandBModel" }]);
    });
    await act(async () => {
      resolveA([{ code: 111, name: "BrandAModel" }]);
    });

    // BrandBModel should be visible; BrandAModel should NOT (stale, discarded)
    await waitFor(() => screen.getByRole("option", { name: "BrandBModel" }));
    expect(screen.queryByRole("option", { name: "BrandAModel" })).toBeNull();
  });
});
