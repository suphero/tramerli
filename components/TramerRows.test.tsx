import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TramerRows } from "@/components/TramerRows";

describe("TramerRows", () => {
  it("adds a row and reports a valid tramer with YYYY-MM-01 date", () => {
    const onChange = vi.fn();
    render(<TramerRows vehicleYear={null} onChange={onChange} />);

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
    render(<TramerRows vehicleYear={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));
    fireEvent.change(screen.getByLabelText("Ay"), { target: { value: "6" } });
    // no year, no amount
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("does not offer tramer years older than the vehicle year", () => {
    const onChange = vi.fn();
    render(<TramerRows vehicleYear={2020} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));

    expect(screen.queryByRole("option", { name: "2019" })).toBeNull();
    expect(screen.getByRole("option", { name: "2020" })).toBeInTheDocument();
  });

  it("drops tramer records once the vehicle year moves past them", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <TramerRows vehicleYear={2018} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));
    fireEvent.change(screen.getByLabelText("Ay"), { target: { value: "6" } });
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2019" } });
    fireEvent.change(screen.getByLabelText("Tutar"), { target: { value: "50000" } });
    expect(onChange).toHaveBeenLastCalledWith([
      { date: "2019-06-01", amount: 50000 },
    ]);

    // Vehicle year rises above the existing record → it must drop out.
    rerender(<TramerRows vehicleYear={2020} onChange={onChange} />);
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("reports the row count to onRowCountChange as rows are added and removed", () => {
    const onChange = vi.fn();
    const onRowCountChange = vi.fn();
    render(
      <TramerRows vehicleYear={null} onChange={onChange} onRowCountChange={onRowCountChange} />,
    );
    // Reports 0 on mount.
    expect(onRowCountChange).toHaveBeenLastCalledWith(0);

    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));
    expect(onRowCountChange).toHaveBeenLastCalledWith(1);

    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));
    expect(onRowCountChange).toHaveBeenLastCalledWith(2);

    // Remove the first row → count drops to 1.
    fireEvent.click(screen.getAllByRole("button", { name: /tramer satırını sil/i })[0]);
    expect(onRowCountChange).toHaveBeenLastCalledWith(1);
  });
});
