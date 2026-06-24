import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TramerRows } from "@/components/TramerRows";

describe("TramerRows", () => {
  it("adds a row and reports a valid tramer with YYYY-MM-01 date", () => {
    const onChange = vi.fn();
    render(<TramerRows onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));

    fireEvent.change(screen.getByLabelText("Ay"), { target: { value: "6" } });
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2023" } });
    fireEvent.change(screen.getByLabelText("Tutar"), { target: { value: "100000" } });

    expect(onChange).toHaveBeenLastCalledWith([
      { date: "2023-06-01", amount: 100000 },
    ]);
  });

  it("omits incomplete rows", () => {
    const onChange = vi.fn();
    render(<TramerRows onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));
    fireEvent.change(screen.getByLabelText("Ay"), { target: { value: "6" } });
    // no year, no amount
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
});
