import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { VehicleSelect } from "@/components/VehicleSelect";
import { getCatalogBrands } from "@/lib/catalog";

vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012, 2011]),
}));
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn(async () => [{ code: 3, name: "ALFA", slug: "alfa" }]),
  getCatalogModels: vi.fn(async () => [{ code: 210, name: "147", slug: "147" }]),
}));

describe("VehicleSelect (year-first)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cascades year -> brand -> model and reports the selection", async () => {
    const onChange = vi.fn();
    render(<VehicleSelect onChange={onChange} />);

    // Yıl is still a native select.
    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    // Marka is a searchable combobox: open it, then pick an option.
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));

    // Model combobox becomes enabled once a brand is chosen.
    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.click(await screen.findByRole("option", { name: "147" }));

    expect(onChange).toHaveBeenLastCalledWith({
      brandCode: 3,
      modelCode: 210,
      year: 2012,
      brandSlug: "alfa",
      modelSlug: "147",
      brandName: "ALFA",
      modelName: "147",
    });
  });

  it("shows an inline error and empty brand list when getCatalogBrands rejects", async () => {
    vi.mocked(getCatalogBrands).mockRejectedValueOnce(new Error("boom"));
    render(<VehicleSelect onChange={vi.fn()} />);

    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    await waitFor(() => screen.getByRole("alert"));
    expect(screen.getByRole("alert")).toHaveTextContent(/Markalar yüklenemedi/i);

    // Opening the Marka combobox shows no loaded option (only the empty state).
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    expect(screen.queryByRole("option", { name: "ALFA" })).toBeNull();
  });

  it("ignores a stale getCatalogBrands resolution when the year changes rapidly (race guard)", async () => {
    let resolveA!: (v: { code: number; name: string; slug: string }[]) => void;
    let resolveB!: (v: { code: number; name: string; slug: string }[]) => void;
    const pA = new Promise<{ code: number; name: string; slug: string }[]>((r) => (resolveA = r));
    const pB = new Promise<{ code: number; name: string; slug: string }[]>((r) => (resolveB = r));
    vi.mocked(getCatalogBrands).mockReturnValueOnce(pA).mockReturnValueOnce(pB);

    render(<VehicleSelect onChange={vi.fn()} />);
    await waitFor(() => screen.getByRole("option", { name: "2012" }));

    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } }); // request A
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2011" } }); // request B (latest)

    // Resolve the LATEST first, then the stale earlier one — stale must be ignored.
    resolveB([{ code: 9, name: "AUDI", slug: "audi" }]);
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    await screen.findByRole("option", { name: "AUDI" });
    resolveA([{ code: 3, name: "ALFA", slug: "alfa" }]);

    await waitFor(() => {
      expect(screen.queryByRole("option", { name: "ALFA" })).toBeNull();
    });
    expect(screen.getByRole("option", { name: "AUDI" })).toBeInTheDocument();
  });
});
