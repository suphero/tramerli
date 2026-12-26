import { afterEach, describe, it, expect, vi } from "vitest";
import { act, render, screen, fireEvent, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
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

  it("seeds rows from initial tramers and reports them via onChange", () => {
    const onChange = vi.fn();
    render(<TramerRows vehicleYear={2020} onChange={onChange} initial={[{ date: "2024-01-01", amount: 50000 }]} />);
    expect(screen.getByLabelText("Ay")).toHaveValue("1");
    expect(screen.getByLabelText("Yıl")).toHaveValue("2024");
    expect(screen.getByLabelText("Tutar")).toHaveValue(50000);
    expect(onChange).toHaveBeenCalledWith([{ date: "2024-01-01", amount: 50000 }]);
  });

  describe("İstanbul'da yılbaşı", () => {
    const NEW_YEAR = Date.UTC(2026, 11, 31, 21);
    const saved = [{ date: "2025-03-01", amount: 5000 }];
    const years = () => within(screen.getByLabelText("Yıl")).getAllByRole("option").map((o) => o.textContent);
    const at = (now: number) => vi.useFakeTimers({ toFake: ["Date"], now });
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      document.body.innerHTML = "";
    });

    it.each([
      ["hemen önce son yıl 2026'dır", NEW_YEAR - 1, ["Yıl", "2026", "2025"]],
      ["2027 seçilebilir", NEW_YEAR, ["Yıl", "2027", "2026", "2025"]],
    ])("%s", (_ad, now, expected) => {
      at(now);
      render(<TramerRows vehicleYear={2025} onChange={vi.fn()} initial={saved} />);
      expect(years()).toEqual(expected);
    });

    it("saati geri olan cihazda linkten gelen kaydın yılı seçili kalır", () => {
      at(Date.UTC(2020, 0, 1));
      render(<TramerRows vehicleYear={2024} onChange={vi.fn()} initial={saved} />);
      expect(screen.getByLabelText("Yıl")).toHaveValue("2025");
    });

    it("önce çizilmiş sayfa sonra açılınca hidrasyon tutar ve 2027 eklenir", async () => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      const onRecoverableError = vi.fn();
      const rows = <TramerRows vehicleYear={2025} onChange={() => {}} initial={saved} renderedYear={2026} />;
      at(NEW_YEAR - 1);
      const container = document.body.appendChild(document.createElement("div"));
      container.innerHTML = renderToString(rows);
      const select = screen.getByLabelText("Yıl");
      expect(years()).toEqual(["Yıl", "2026", "2025"]);

      at(NEW_YEAR);
      const root = await act(async () => hydrateRoot(container, rows, { onRecoverableError }));
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(errors).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Yıl")).toBe(select);
      expect(select).toHaveValue("2025");
      expect(years()).toEqual(["Yıl", "2027", "2026", "2025"]);
      await act(async () => root.unmount());
    });
  });
});
