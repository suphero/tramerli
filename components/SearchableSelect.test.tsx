import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SearchableSelect } from "@/components/SearchableSelect";

const OPTIONS = [
  { code: 1, name: "Mercedes-Benz" },
  { code: 2, name: "BMW" },
  { code: 3, name: "Škoda" },
];

describe("SearchableSelect", () => {
  it("opens, filters by typed query, and reports the chosen code", async () => {
    const onChange = vi.fn();
    render(
      <SearchableSelect ariaLabel="Marka" options={OPTIONS} value={null} onChange={onChange} />,
    );

    // Closed by default — no options rendered.
    expect(screen.queryByRole("option")).toBeNull();

    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    expect(screen.getAllByRole("option")).toHaveLength(3);

    // Typing narrows the list (case-insensitive substring).
    fireEvent.change(screen.getByLabelText("Marka ara"), { target: { value: "mer" } });
    expect(screen.getByRole("option", { name: "Mercedes-Benz" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "BMW" })).toBeNull();

    fireEvent.click(screen.getByRole("option", { name: "Mercedes-Benz" }));
    expect(onChange).toHaveBeenCalledWith(1);
    // Panel closes after selection.
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("matches diacritics insensitively (sko -> Škoda)", () => {
    render(
      <SearchableSelect ariaLabel="Marka" options={OPTIONS} value={null} onChange={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.change(screen.getByLabelText("Marka ara"), { target: { value: "sko" } });
    expect(screen.getByRole("option", { name: "Škoda" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "BMW" })).toBeNull();
  });

  it("shows the empty state when nothing matches", () => {
    render(
      <SearchableSelect ariaLabel="Marka" options={OPTIONS} value={null} onChange={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.change(screen.getByLabelText("Marka ara"), { target: { value: "zzz" } });
    expect(screen.queryByRole("option")).toBeNull();
    expect(screen.getByText("Sonuç yok")).toBeInTheDocument();
  });

  it("does not open while disabled", () => {
    render(
      <SearchableSelect ariaLabel="Marka" options={OPTIONS} value={null} onChange={vi.fn()} disabled />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    expect(screen.queryByRole("option")).toBeNull();
  });
});
