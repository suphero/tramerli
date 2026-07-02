import { render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getProvinceSnapshot: vi.fn(),
}));

import { ProvinceSection } from "@/components/ProvinceSection";
import { getProvinceSnapshot } from "@/lib/catalog";
import { PROVINCES } from "@/lib/provinces";

describe("ProvinceSection", () => {
  it("renders all 81 province rows with links, formatted values and signed change; missing data shows '—'", async () => {
    vi.mocked(getProvinceSnapshot).mockResolvedValueOnce([
      { code: "TR100", period: 202605, value: 15000 },
      { code: "TR100", period: 202604, value: 14000 },
      { code: "TR310", period: 202605, value: 8000 },
      // TR310 has no previous-period row → change is "—"; TR212 (Edirne) has no
      // row at all in either period → both value and change are "—".
    ]);

    const ui = await ProvinceSection();
    render(ui!);

    expect(screen.getByRole("heading", { level: 2, name: "İllere göre devir" })).toBeInTheDocument();

    const rows = screen.getAllByRole("row");
    expect(rows.length).toBe(PROVINCES.length + 1); // + header row

    const istanbulLink = screen.getByRole("link", { name: "İstanbul" });
    expect(istanbulLink).toHaveAttribute("href", "/istatistikler/ikinci-el-devir/istanbul");
    const istanbulRow = istanbulLink.closest("tr")!;
    expect(within(istanbulRow).getByText("15.000")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("+%7,14")).toBeInTheDocument();

    const izmirRow = screen.getByRole("link", { name: "İzmir" }).closest("tr")!;
    expect(within(izmirRow).getByText("8.000")).toBeInTheDocument();
    expect(within(izmirRow).getByText("—")).toBeInTheDocument();

    const edirneRow = screen.getByRole("link", { name: "Edirne" }).closest("tr")!;
    expect(within(edirneRow).getAllByText("—")).toHaveLength(2);

    // Confirms the map wired through successfully (end-to-end sanity, not just the table).
    await screen.findByText(/81 ilin son ay devir haritası/);
  });

  it("returns null (no section) when the snapshot is empty", async () => {
    vi.mocked(getProvinceSnapshot).mockResolvedValueOnce([]);
    const ui = await ProvinceSection();
    expect(ui).toBeNull();
  });
});
