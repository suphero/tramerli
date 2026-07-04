import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AgeFinderResults } from "@/components/AgeFinderResults";
import type { AgeModelRow } from "@/lib/api";
import type { FinderPreset } from "@/lib/presets";

const searchAgeMock = vi.fn();
vi.mock("@/lib/api", () => ({
  searchAge: (...args: unknown[]) => searchAgeMock(...args),
}));

const preset: FinderPreset = {
  slug: "yasa-gore-deger-kaybi-en-dusuk-araclar",
  axis: "yas",
  sort: "age_drop_min",
  level: "model",
  title: "t",
  h1: "h1",
  description: "d",
  menuTitle: "m",
  menuDesc: "md",
  intro: "i",
};

function row(i: number): AgeModelRow {
  return {
    to_year: 2024,
    from_year: 2023,
    brand: { code: i, name: `Marka${i}`, slug: `marka-${i}` },
    model: { code: 1, name: "Model", slug: "model" },
    price: 1_000_000,
    drop_amount: -100_000,
    drop_ratio: -0.1,
  };
}

// start: sayfalama offset'i — load-more 2. sayfayı offset=25 ile ister, o yüzden 2.
// sayfa satırları marka-25.. olmalı (marka-0..'la ÇAKIŞMASIN). Aksi halde append edilen
// liste aynı (year,brand,model) anahtarını iki kez içerir → React "duplicate key" uyarısı
// (gerçek prod sayfalaması offset'li farklı satır döndürdüğü için bu yalnız fixture kusuruydu).
function rowsOf(count: number, start = 0): AgeModelRow[] {
  return Array.from({ length: count }, (_, i) => row(start + i));
}

describe("AgeFinderResults", () => {
  beforeEach(() => {
    searchAgeMock.mockReset();
    window.history.replaceState(null, "", `/bul/${preset.slug}`);
  });

  it("renders the two segmented switch groups (metric + N)", () => {
    render(<AgeFinderResults preset={preset} initialRows={rowsOf(25)} initialN={1} initialMetric="oran" />);
    expect(screen.getByRole("button", { name: "Oran" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tutar" })).toBeInTheDocument();
    for (const y of [1, 2, 3, 4, 5]) {
      expect(screen.getByRole("button", { name: `${y} yıl` })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "1 yıl" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Oran" })).toHaveAttribute("aria-pressed", "true");
  });

  it("clicking an N button calls searchAge with n:3, replaces the rows, and updates the URL", async () => {
    searchAgeMock.mockResolvedValue([row(99)]);
    render(<AgeFinderResults preset={preset} initialRows={rowsOf(25)} initialN={1} initialMetric="oran" />);

    await userEvent.click(screen.getByRole("button", { name: "3 yıl" }));

    await waitFor(() => {
      expect(searchAgeMock).toHaveBeenCalledWith(
        expect.objectContaining({ sort: "age_drop_min", l: "model", n: 3, m: "oran", limit: 25, offset: 0 })
      );
    });
    expect(await screen.findByText(/Marka99/)).toBeInTheDocument();
    expect(screen.queryByText(/Marka0 /)).not.toBeInTheDocument();
    expect(window.location.search).toBe("?n=3");
  });

  it("clicking Tutar calls searchAge with m:tutar and clears n from the URL when n is back at default", async () => {
    searchAgeMock.mockResolvedValue(rowsOf(5));
    render(<AgeFinderResults preset={preset} initialRows={rowsOf(25)} initialN={1} initialMetric="oran" />);

    await userEvent.click(screen.getByRole("button", { name: "Tutar" }));

    await waitFor(() => {
      expect(searchAgeMock).toHaveBeenCalledWith(
        expect.objectContaining({ m: "tutar", n: 1 })
      );
    });
    expect(window.location.search).toBe("?m=tutar");
  });

  it("hides 'Daha fazla göster' when a switch response is shorter than a full page", async () => {
    searchAgeMock.mockResolvedValue(rowsOf(3));
    render(<AgeFinderResults preset={preset} initialRows={rowsOf(25)} initialN={1} initialMetric="oran" />);
    expect(screen.getByRole("button", { name: /Daha fazla göster/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Tutar" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /Daha fazla göster/ })).toBeNull();
    });
  });

  it("shows 'Daha fazla göster' for a full first page and carries n/m/l/sort on load-more", async () => {
    render(<AgeFinderResults preset={preset} initialRows={rowsOf(25)} initialN={2} initialMetric="tutar" />);
    searchAgeMock.mockResolvedValue(rowsOf(10, 25)); // 2. sayfa (offset=25): marka-25..34 — 1. sayfayla çakışmaz
    // Regresyon guard'ı: append edilen 2. sayfa 1. sayfayla çakışan React key üretmemeli
    // (üretirse React console.error'a "Encountered two children with the same key" basar).
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await userEvent.click(screen.getByRole("button", { name: /Daha fazla göster/ }));

    await waitFor(() => {
      expect(searchAgeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          sort: "age_drop_min",
          l: "model",
          n: 2,
          m: "tutar",
          limit: 25,
          offset: 25,
        })
      );
    });
    expect(await screen.findByText(/Marka34/)).toBeInTheDocument(); // 2. sayfa (marka-25..34) render oldu
    expect(errSpy.mock.calls.some((c) => String(c[0]).includes("same key"))).toBe(false);
    errSpy.mockRestore();
  });
});
